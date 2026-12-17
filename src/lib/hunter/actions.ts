"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getActionUser } from "@/lib/auth/user";
import { fieldErrors, type FormState } from "@/lib/auth/validation";
import { normalizeDomain, normalizePhone, quoted, uuidSchema } from "@/lib/crm/validation";
import { campaignSchema } from "@/lib/hunter/validation";
import { buildTextQuery, mapPlace, pagesFor, partitionNew, PAGE_SIZE, type CompanyFromPlace } from "@/lib/hunter/places";
import { monthlyRequestLimit, PlacesError, placesConfigured, searchTextPage } from "@/lib/hunter/client";

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};

export async function createCampaignAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getActionUser();
  if (!user) return { message: "Sua sessão expirou. Entre novamente." };

  const values = Object.fromEntries([...fd.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
  const parsed = campaignSchema.safeParse({
    name: str(fd, "name"),
    segment: str(fd, "segment"),
    location: str(fd, "location"),
    target_quantity: str(fd, "target_quantity"),
    service_ids: fd.getAll("service_ids").filter((v): v is string => typeof v === "string"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const { service_ids, ...c } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("campaigns")
    .insert({ ...c, search_parameters: { source: "google_places", query: buildTextQuery(c.segment, c.location) } })
    .select("id")
    .single();
  if (error || !data) return { message: "Não foi possível criar a campanha.", values };

  if (service_ids.length) {
    await supabase.from("campaign_services").insert(service_ids.map((service_id) => ({ campaign_id: data.id, service_id })));
  }
  revalidatePath("/campanhas");
  redirect(`/campanhas/${data.id}`);
}

export type RunSummary = {
  query: string;
  requests: number;
  found: number;
  created: number;
  existing: number;
  skipped: number;
  withoutPhone: number;
  withoutWebsite: number;
};

export type RunState = FormState & { summary?: RunSummary };

/** Executa a busca no Google Places e grava as empresas no CRM (com deduplicação). */
export async function runCampaignAction(_prev: RunState, fd: FormData): Promise<RunState> {
  const user = await getActionUser();
  if (!user) return { message: "Sua sessão expirou. Entre novamente." };
  if (!placesConfigured()) return { message: "Configure GOOGLE_PLACES_API_KEY no .env.local e reinicie o servidor." };

  const id = uuidSchema.safeParse(str(fd, "id"));
  if (!id.success) return { message: "Campanha inválida." };

  const supabase = await createClient();
  const { data: campaign } = await supabase
    .from("campaigns")
    .select("id, segment, location, target_quantity, status")
    .eq("id", id.data)
    .maybeSingle();
  if (!campaign?.segment || !campaign.location) return { message: "Campanha não encontrada ou incompleta." };
  if (campaign.status === "cancelled") return { message: "Campanha cancelada." };

  // Controle de cota mensal
  const { data: used } = await supabase.rpc("places_usage_month", { p_sku: "text_search_enterprise" });
  const remaining = monthlyRequestLimit() - (used ?? 0);
  const target = campaign.target_quantity ?? PAGE_SIZE;
  const pages = Math.min(pagesFor(target), Math.max(0, remaining));
  if (pages <= 0) {
    return { message: `Limite mensal de ${monthlyRequestLimit()} requisições atingido. Ajuste HUNTER_MONTHLY_REQUEST_LIMIT ou aguarde o próximo mês.` };
  }

  const textQuery = buildTextQuery(campaign.segment, campaign.location);
  const candidates: CompanyFromPlace[] = [];
  let requests = 0;
  let rawCount = 0;
  let pageToken: string | undefined;
  let failure: string | undefined;

  try {
    for (let i = 0; i < pages; i++) {
      const pageSize = Math.min(PAGE_SIZE, target - rawCount);
      if (pageSize <= 0) break;
      const res = await searchTextPage({ textQuery, pageSize, pageToken });
      requests++;
      rawCount += res.places.length;
      for (const p of res.places) {
        const m = mapPlace(p, campaign.segment);
        if (m) candidates.push(m);
      }
      pageToken = res.nextPageToken;
      if (!pageToken) break;
    }
  } catch (e) {
    failure = e instanceof PlacesError ? e.userMessage : "Erro inesperado na busca.";
  }

  // Registra o uso mesmo em caso de falha parcial (requisições já foram cobradas pelo Google).
  if (requests > 0) {
    await supabase.from("places_usage").insert({ campaign_id: campaign.id, requests, results: rawCount, created_by: user.id });
  }
  if (failure && candidates.length === 0) return { message: failure };

  // Deduplicação: busca existentes por ID de origem, domínio e telefone
  const ids = candidates.map((c) => c.source_id);
  const domains = [...new Set(candidates.map((c) => normalizeDomain(c.website)).filter(Boolean))] as string[];
  const phones = [...new Set(candidates.map((c) => normalizePhone(c.phone)).filter(Boolean))] as string[];
  const inList = (vals: string[]) => `(${vals.map(quoted).join(",")})`;
  const ors = [
    ids.length ? `source_id.in.${inList(ids)}` : null,
    domains.length ? `website_domain.in.${inList(domains)}` : null,
    phones.length ? `phone_normalized.in.${inList(phones)}` : null,
  ].filter(Boolean) as string[];

  const { data: existing } = ors.length
    ? await supabase.from("companies").select("id, source, source_id, website_domain, phone_normalized").or(ors.join(","))
    : { data: [] };

  const { toInsert, matchedIds } = partitionNew(candidates, existing ?? []);

  let createdIds: string[] = [];
  if (toInsert.length) {
    const { data: inserted, error } = await supabase.from("companies").insert(toInsert).select("id");
    if (error) {
      // Conflito raro (cadastro simultâneo): tenta um a um e ignora os que já existem.
      for (const row of toInsert) {
        const { data: one } = await supabase.from("companies").insert(row).select("id").maybeSingle();
        if (one) createdIds.push(one.id);
      }
    } else {
      createdIds = (inserted ?? []).map((r) => r.id);
    }
  }

  const leadIds = [...new Set([...createdIds, ...matchedIds])];
  if (leadIds.length) {
    await supabase
      .from("campaign_leads")
      .upsert(leadIds.map((company_id) => ({ campaign_id: campaign.id, company_id })), {
        onConflict: "campaign_id,company_id",
        ignoreDuplicates: true,
      });
  }

  const summary: RunSummary = {
    query: textQuery,
    requests,
    found: rawCount,
    created: createdIds.length,
    existing: matchedIds.length,
    skipped: rawCount - candidates.length,
    withoutPhone: toInsert.filter((c) => !c.phone).length,
    withoutWebsite: toInsert.filter((c) => !c.website).length,
  };

  await supabase
    .from("campaigns")
    .update({ status: "completed", last_run_at: new Date().toISOString(), last_run_summary: summary })
    .eq("id", campaign.id);

  revalidatePath(`/campanhas/${campaign.id}`);
  revalidatePath("/campanhas");
  revalidatePath("/empresas");
  revalidatePath("/");
  return { ok: true, summary, message: failure ? `Busca parcial: ${failure}` : undefined };
}
