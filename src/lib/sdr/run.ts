import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { AiError } from "@/lib/ai/core";
import { runAi } from "@/lib/ai/router";
import { SDR_SYSTEM, buildSdrPrompt, channelWarning, checkMessage, pickChannel, sdrOutputSchema, serviceIdFromCode, type Channel, type SdrAudit } from "@/lib/sdr/sdr";

const CHANNELS: Channel[] = ["whatsapp", "email", "phone"];
export type SdrRun = { ok: boolean; message: string; code?: string; outreachId?: string; channel?: Channel; cost?: number };

/**
 * Gera o rascunho da primeira abordagem (tela e API interna). Nunca envia nada.
 * `senderId`: perfil cujo nome assina a mensagem; sem ele, usa o primeiro administrador ativo.
 */
export async function generateOutreach(supabase: SupabaseClient<Database>, companyId: string, opts: { channel?: string; senderId?: string | null; botMode?: boolean } = {}): Promise<SdrRun> {
  const profileQuery = opts.senderId
    ? supabase.from("profiles").select("full_name, email").eq("id", opts.senderId).maybeSingle()
    : supabase.from("profiles").select("full_name, email").eq("role", "admin").eq("active", true).order("created_at").limit(1).maybeSingle();
  const [{ data: company }, { data: audit }, { data: services }, { data: profile }] = await Promise.all([
    supabase.from("companies").select("id, name, segment, city, phone_normalized, email, do_not_contact, archived_at").eq("id", companyId).maybeSingle(),
    supabase.from("audits").select("id, summary, observed_facts, hypotheses, opportunities, recommended_service_id, site_score, site_issues")
      .eq("company_id", companyId).order("version", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("services").select("id, name, description, problems_solved, deliverables").eq("active", true).order("name"),
    profileQuery,
  ]);
  if (!company) return { ok: false, message: "Empresa não encontrada." };
  if (company.archived_at) return { ok: false, message: "Empresa arquivada." };
  if (company.do_not_contact) return { ok: false, message: "Empresa marcada como “não contatar”: nenhuma abordagem é gerada." };
  if (!audit) return { ok: false, message: "Faça primeiro a “Análise com IA”: o SDR escreve a partir dela." };

  const chosen = String(opts.channel ?? "");
  const channel: Channel = CHANNELS.includes(chosen as Channel) ? (chosen as Channel) : pickChannel(company);
  const sender = profile?.full_name?.trim() || profile?.email?.split("@")[0] || "Equipe Vexa Flows";

  let result;
  try {
    result = await runAi({
      task: "sdr_draft",
      system: SDR_SYSTEM,
      prompt: buildSdrPrompt({ company, audit: audit as unknown as SdrAudit, services: services ?? [], channel, sender, botMode: opts.botMode }),
      schema: sdrOutputSchema,
      toolName: "registrar_abordagem",
      toolDescription: "Registra o rascunho da primeira abordagem: diagnóstico interno, serviço, assunto, mensagem, perguntas de qualificação e próxima ação.",
      maxTokens: 1200,
      companyId: company.id,
    }, supabase);
  } catch (err) {
    return { ok: false, code: err instanceof AiError ? err.code : "error", message: err instanceof AiError ? err.userMessage : "Falha inesperada ao gerar a abordagem." };
  }

  const out = result.data;
  const serviceId = serviceIdFromCode(out.service, services ?? []);
  const { data: created, error } = await supabase.from("outreach_messages").insert({
    company_id: company.id,
    audit_id: audit.id,
    channel,
    subject: channel === "email" ? out.subject.trim() || null : null,
    content: out.message.trim(),
    diagnosis: out.diagnosis,
    service_id: serviceId,
    qualification_questions: out.qualification_questions,
    next_action: out.next_action,
    warnings: [channelWarning(channel, company.phone_normalized), ...checkMessage(out.message, channel)].filter((x): x is string => Boolean(x)),
    ai_log_id: result.logId,
  }).select("id").single();
  if (error) return { ok: false, message: "A IA respondeu, mas não foi possível salvar o rascunho." };
  return { ok: true, channel, outreachId: created?.id, cost: result.cost, message: `Rascunho criado (${channel === "whatsapp" ? "WhatsApp" : channel === "email" ? "e-mail" : "ligação"}) · custo US$ ${result.cost.toFixed(4)}. Revise e aprove.` };
}
