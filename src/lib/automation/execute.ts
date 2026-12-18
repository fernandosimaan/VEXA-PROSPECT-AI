import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { auditCompany } from "@/lib/auditor/run";
import { runCampaign } from "@/lib/hunter/run";
import { generateOutreach } from "@/lib/sdr/run";
import type { InternalRequest } from "@/lib/automation/protocol";

type Db = SupabaseClient<Database>;
export type OpResult = { ok: boolean; result: Record<string, unknown>; error?: string };

const STOP_CODES = new Set(["budget", "not_configured", "auth"]); // não adianta continuar o lote

/** Executa uma operação armazenada (campaign.start, audit.request, outreach.generate) com o cliente de serviço. */
export async function executeOperation(db: Db, req: InternalRequest): Promise<OpResult> {
  switch (req.operation) {
    case "campaign.start": {
      const r = await runCampaign(db, req.payload.campaign_id, null);
      return { ok: Boolean(r.ok), result: { summary: r.summary ?? null, message: r.message ?? null }, error: r.ok ? undefined : r.message };
    }

    case "audit.request": {
      if ("company_id" in req.payload) {
        const r = await auditCompany(db, req.payload.company_id, { force: req.payload.force });
        return { ok: r.ok, result: { ...r }, error: r.ok ? undefined : r.message };
      }
      // Lote: empresas ainda sem nota, mais recentes primeiro, sem "não contatar"
      const { data: pending, error } = await db.from("companies").select("id, name")
        .is("archived_at", null).eq("do_not_contact", false).is("scored_at", null)
        .order("created_at", { ascending: false }).limit(req.payload.pending_limit);
      if (error) return { ok: false, result: {}, error: "Falha ao listar empresas pendentes." };
      const items: Record<string, unknown>[] = [];
      let stopped: string | null = null;
      for (const c of pending ?? []) {
        const r = await auditCompany(db, c.id);
        items.push({ company_id: c.id, name: c.name, ok: r.ok, score: r.score ?? null, cost: r.cost ?? 0, message: r.message });
        if (!r.ok && r.code && STOP_CODES.has(r.code)) { stopped = r.message; break; }
      }
      const ok = items.filter((i) => i.ok).length;
      return { ok: !stopped, result: { processed: items.length, succeeded: ok, items, stopped }, error: stopped ?? undefined };
    }

    case "outreach.generate": {
      if ("company_id" in req.payload) {
        const r = await generateOutreach(db, req.payload.company_id);
        return { ok: r.ok, result: { ...r }, error: r.ok ? undefined : r.message };
      }
      // Lote: empresas com nota ≥ mínimo, sem "não contatar" e ainda sem nenhuma abordagem
      const { data: candidates, error } = await db.from("companies").select("id, name, lead_score")
        .is("archived_at", null).eq("do_not_contact", false).gte("lead_score", req.payload.min_score)
        .order("lead_score", { ascending: false }).limit(req.payload.limit * 4);
      if (error) return { ok: false, result: {}, error: "Falha ao listar empresas." };
      const ids = (candidates ?? []).map((c) => c.id);
      const { data: existing } = ids.length
        ? await db.from("outreach_messages").select("company_id").in("company_id", ids)
        : { data: [] as { company_id: string }[] };
      const done = new Set((existing ?? []).map((e) => e.company_id));
      const todo = (candidates ?? []).filter((c) => !done.has(c.id)).slice(0, req.payload.limit);
      const items: Record<string, unknown>[] = [];
      let stopped: string | null = null;
      for (const c of todo) {
        const r = await generateOutreach(db, c.id);
        items.push({ company_id: c.id, name: c.name, score: c.lead_score, ok: r.ok, channel: r.channel ?? null, message: r.message });
        if (!r.ok && r.code && STOP_CODES.has(r.code)) { stopped = r.message; break; }
      }
      return { ok: !stopped, result: { processed: items.length, succeeded: items.filter((i) => i.ok).length, items, stopped }, error: stopped ?? undefined };
    }

    default:
      return { ok: false, result: {}, error: "Operação não executável." };
  }
}
