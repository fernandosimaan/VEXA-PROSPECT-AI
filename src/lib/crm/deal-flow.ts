import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { STAGE_IDS, type Stage } from "@/lib/crm/pipeline";

/** Leva a oportunidade aberta da empresa até `target` (nunca volta etapa). Cria uma se `create` e não houver. */
export async function advanceDeal(
  db: SupabaseClient<Database>, companyId: string, target: Stage,
  opts: { create: boolean; serviceId: string | null; userId: string | null },
): Promise<string | null> {
  const { data: deal } = await db.from("deals").select("id, stage")
    .eq("company_id", companyId).is("archived_at", null).not("stage", "in", "(won,lost)")
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (deal) {
    if (STAGE_IDS.indexOf(deal.stage as Stage) < STAGE_IDS.indexOf(target))
      await db.from("deals").update({ stage: target }).eq("id", deal.id);
    return deal.id;
  }
  if (!opts.create) return null;
  const { data } = await db.from("deals")
    .insert({ company_id: companyId, stage: target, service_id: opts.serviceId, responsible_user: opts.userId }).select("id").single();
  return data?.id ?? null;
}
