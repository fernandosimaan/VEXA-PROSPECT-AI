"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getActionUser } from "@/lib/auth/user";
import type { FormState } from "@/lib/auth/validation";
import { uuidSchema } from "@/lib/crm/validation";
import { AiError } from "@/lib/ai/core";
import { runAi } from "@/lib/ai/router";
import { readCompanySite } from "@/lib/auditor/site";
import { AUDIT_SYSTEM, auditOutputSchema, buildAuditPrompt, buildJustification, deterministicScore, finalScore, sanitizeAudit } from "@/lib/auditor/audit";

/** Auditor + Lead Scoring de uma empresa. Reaproveita a análise se os dados não mudaram (salvo "refazer"). */
export async function analyzeCompanyAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getActionUser();
  if (!user) return { message: "Sua sessão expirou. Entre novamente." };
  const id = uuidSchema.safeParse(fd.get("id"));
  if (!id.success) return { message: "Empresa inválida." };
  const force = fd.get("force") === "1";

  const supabase = await createClient();
  const [{ data: company }, { data: services }, { data: last }] = await Promise.all([
    supabase.from("companies").select("*").eq("id", id.data).maybeSingle(),
    supabase.from("services").select("id, name, description, problems_solved, target_audience").eq("active", true).order("name"),
    supabase.from("audits").select("version, input_hash").eq("company_id", id.data).order("version", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (!company) return { message: "Empresa não encontrada." };
  if (company.archived_at) return { message: "Empresa arquivada: restaure antes de analisar." };

  const site = await readCompanySite(company.website);
  const { prompt, sources } = buildAuditPrompt(company, site, services ?? []);
  const hash = createHash("sha256").update(AUDIT_SYSTEM).update(prompt).digest("hex");
  if (!force && last?.input_hash === hash)
    return { ok: true, message: `Os dados não mudaram desde a análise v${last.version}. Nada foi gasto. Use “Refazer” para forçar.` };

  let result;
  try {
    result = await runAi({
      task: "audit",
      system: AUDIT_SYSTEM,
      prompt,
      schema: auditOutputSchema,
      toolName: "registrar_auditoria",
      toolDescription: "Registra a auditoria comercial da empresa: fatos com fonte, hipóteses, oportunidades do catálogo, confiança e aderência.",
      maxTokens: 1800,
      companyId: company.id,
    });
  } catch (err) {
    return { message: err instanceof AiError ? err.userMessage : "Falha inesperada ao analisar." };
  }

  const a = sanitizeAudit(result.data, sources, services ?? []);
  const readAt = new Date().toISOString();
  const sourceList = [
    { id: "crm", label: "Cadastro no CRM", read_at: readAt },
    ...(site.status === "ok"
      ? [{ id: "site:sinais", label: "Código do site", url: site.finalUrl, read_at: readAt }, ...site.pages.map((p) => ({ id: p.id, label: "Página do site", url: p.url, read_at: readAt }))]
      : [{ id: "site", label: site.reason, read_at: readAt }]),
  ];

  const { data: audit, error: auditErr } = await supabase.from("audits").insert({
    company_id: company.id,
    version: 0, // definido pelo trigger audits_version
    summary: a.summary,
    observed_facts: a.observed_facts,
    hypotheses: a.hypotheses,
    opportunities: a.opportunities,
    confidence: a.confidence,
    sources: sourceList,
    recommended_service_id: a.recommended_service_id,
    input_hash: hash,
    ai_log_id: result.logId,
  }).select("id, version").single();
  if (auditErr || !audit) return { message: "A IA respondeu, mas não foi possível salvar a análise." };

  const det = deterministicScore(company, site);
  const score = finalScore(det.score, a.fit_score, company.do_not_contact);
  const { error: scoreErr } = await supabase.from("lead_scores").insert({
    company_id: company.id,
    audit_id: audit.id,
    score,
    deterministic_score: det.score,
    ai_score: a.fit_score,
    criteria: { weights: { deterministic: 0.4, ai: 0.6 }, deterministic: det.criteria, ai: { fit_score: a.fit_score, justification: a.fit_justification }, do_not_contact: company.do_not_contact },
    justification: buildJustification(det, a, company.do_not_contact),
  });

  revalidatePath(`/empresas/${company.id}`);
  revalidatePath("/empresas");
  if (scoreErr) return { message: `Análise v${audit.version} salva, mas a nota não foi gravada.` };
  return { ok: true, message: `Análise v${audit.version} concluída · nota ${score}/100 · custo US$ ${result.cost.toFixed(4)}.` };
}
