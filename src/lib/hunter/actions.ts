"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getActionUser } from "@/lib/auth/user";
import { fieldErrors, type FormState } from "@/lib/auth/validation";
import { uuidSchema } from "@/lib/crm/validation";
import { campaignSchema } from "@/lib/hunter/validation";
import { buildTextQuery } from "@/lib/hunter/places";
import { runCampaign, type RunState } from "@/lib/hunter/run";

export type { RunState, RunSummary } from "@/lib/hunter/run";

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

/** Botão "Executar busca" da campanha. */
export async function runCampaignAction(_prev: RunState, fd: FormData): Promise<RunState> {
  const user = await getActionUser();
  if (!user) return { message: "Sua sessão expirou. Entre novamente." };
  const id = uuidSchema.safeParse(str(fd, "id"));
  if (!id.success) return { message: "Campanha inválida." };
  const r = await runCampaign(await createClient(), id.data, user.id);
  if (r.summary) {
    revalidatePath(`/campanhas/${id.data}`);
    revalidatePath("/campanhas");
    revalidatePath("/empresas");
    revalidatePath("/");
  }
  return r;
}
