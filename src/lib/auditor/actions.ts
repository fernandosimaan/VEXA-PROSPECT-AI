"use server";

import { z } from "zod";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getActionUser } from "@/lib/auth/user";
import type { FormState } from "@/lib/auth/validation";
import { uuidSchema } from "@/lib/crm/validation";
import { auditCompany } from "@/lib/auditor/run";

/** Botão "Analisar com IA" da página da empresa. */
export async function analyzeCompanyAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getActionUser();
  if (!user) return { message: "Sua sessão expirou. Entre novamente." };
  const id = uuidSchema.safeParse(fd.get("id"));
  if (!id.success) return { message: "Empresa inválida." };
  const r = await auditCompany(await createClient(), id.data, { force: fd.get("force") === "1" });
  if (r.version && !r.reused) {
    revalidatePath(`/empresas/${id.data}`);
    revalidatePath("/empresas");
  }
  return { ok: r.ok, message: r.message };
}

const excludeSchema = z.array(uuidSchema).max(500);
export type BulkItem = { id: string; name: string; ok: boolean; score: number | null; message: string };

/**
 * Analisa (Auditor + nota) um lote pequeno de empresas ainda sem nota. O navegador chama em sequência até acabar,
 * mandando os ids que já tentou para não repetir os que falharam. Para se o orçamento de IA acabar.
 */
export async function analyzeUnscoredBatchAction(excludeIds: string[]): Promise<{ items: BulkItem[]; remaining: number; stopped: string | null; error?: string }> {
  const user = await getActionUser();
  if (!user) return { items: [], remaining: 0, stopped: null, error: "Sua sessão expirou. Entre novamente." };
  const exclude = excludeSchema.safeParse(excludeIds);
  if (!exclude.success) return { items: [], remaining: 0, stopped: null, error: "Lista inválida." };
  const supabase = await createClient();
  let q = supabase.from("companies").select("id, name").is("archived_at", null).eq("do_not_contact", false).is("scored_at", null);
  if (exclude.data.length) q = q.not("id", "in", `(${exclude.data.join(",")})`);
  const { data: batch } = await q.order("created_at", { ascending: false }).limit(3);
  const items: BulkItem[] = [];
  let stopped: string | null = null;
  for (const c of batch ?? []) {
    const r = await auditCompany(supabase, c.id);
    items.push({ id: c.id, name: c.name, ok: r.ok, score: r.score ?? null, message: r.message });
    if (!r.ok && r.code && ["budget", "not_configured", "auth"].includes(r.code)) { stopped = r.message; break; }
  }
  const tried = [...exclude.data, ...items.map((i) => i.id)];
  let rq = supabase.from("companies").select("id", { count: "exact", head: true }).is("archived_at", null).eq("do_not_contact", false).is("scored_at", null);
  if (tried.length) rq = rq.not("id", "in", `(${tried.join(",")})`);
  const { count } = await rq;
  if (items.some((i) => i.ok)) revalidatePath("/empresas");
  return { items, remaining: count ?? 0, stopped };
}
