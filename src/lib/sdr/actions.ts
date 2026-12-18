"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getActionUser } from "@/lib/auth/user";
import { fieldErrors, type FormState } from "@/lib/auth/validation";
import { uuidSchema } from "@/lib/crm/validation";
import { STAGE_IDS, type Stage } from "@/lib/crm/pipeline";
import { AiError } from "@/lib/ai/core";
import { runAi } from "@/lib/ai/router";
import { SDR_SYSTEM, buildSdrPrompt, channelWarning, checkMessage, editOutreachSchema, pickChannel, sdrOutputSchema, serviceIdFromCode, type Channel, type SdrAudit } from "@/lib/sdr/sdr";

const SESSION = "Sua sessão expirou. Entre novamente.";
const CHANNELS: Channel[] = ["whatsapp", "email", "phone"];

function refresh(companyId?: string | null) {
  revalidatePath("/abordagens");
  revalidatePath("/pipeline");
  if (companyId) revalidatePath(`/empresas/${companyId}`);
}

/** Leva a oportunidade aberta da empresa até `target` (nunca volta etapa). Cria uma se `create` e não houver. */
async function advanceDeal(companyId: string, target: Stage, opts: { create: boolean; serviceId: string | null; userId: string }) {
  const supabase = await createClient();
  const { data: deal } = await supabase.from("deals").select("id, stage")
    .eq("company_id", companyId).is("archived_at", null).not("stage", "in", "(won,lost)")
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (deal) {
    if (STAGE_IDS.indexOf(deal.stage as Stage) < STAGE_IDS.indexOf(target))
      await supabase.from("deals").update({ stage: target }).eq("id", deal.id);
    return deal.id;
  }
  if (!opts.create) return null;
  const { data } = await supabase.from("deals")
    .insert({ company_id: companyId, stage: target, service_id: opts.serviceId, responsible_user: opts.userId }).select("id").single();
  return data?.id ?? null;
}

export async function generateOutreachAction(_p: FormState, fd: FormData): Promise<FormState> {
  const user = await getActionUser();
  if (!user) return { message: SESSION };
  const id = uuidSchema.safeParse(fd.get("company_id"));
  if (!id.success) return { message: "Empresa inválida." };

  const supabase = await createClient();
  const [{ data: company }, { data: audit }, { data: services }, { data: profile }] = await Promise.all([
    supabase.from("companies").select("id, name, segment, city, phone_normalized, email, do_not_contact, archived_at").eq("id", id.data).maybeSingle(),
    supabase.from("audits").select("id, summary, observed_facts, hypotheses, opportunities, recommended_service_id")
      .eq("company_id", id.data).order("version", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("services").select("id, name, description, problems_solved, deliverables").eq("active", true).order("name"),
    supabase.from("profiles").select("full_name, email").eq("id", user.id).maybeSingle(),
  ]);
  if (!company) return { message: "Empresa não encontrada." };
  if (company.archived_at) return { message: "Empresa arquivada." };
  if (company.do_not_contact) return { message: "Empresa marcada como “não contatar”: nenhuma abordagem é gerada." };
  if (!audit) return { message: "Faça primeiro a “Análise com IA”: o SDR escreve a partir dela." };

  const chosen = String(fd.get("channel") ?? "");
  const channel: Channel = CHANNELS.includes(chosen as Channel) ? (chosen as Channel) : pickChannel(company);
  const sender = profile?.full_name?.trim() || profile?.email?.split("@")[0] || "Equipe Vexa Flows";

  let result;
  try {
    result = await runAi({
      task: "sdr_draft",
      system: SDR_SYSTEM,
      prompt: buildSdrPrompt({ company, audit: audit as unknown as SdrAudit, services: services ?? [], channel, sender }),
      schema: sdrOutputSchema,
      toolName: "registrar_abordagem",
      toolDescription: "Registra o rascunho da primeira abordagem: diagnóstico interno, serviço, assunto, mensagem, perguntas de qualificação e próxima ação.",
      maxTokens: 1200,
      companyId: company.id,
    });
  } catch (err) {
    return { message: err instanceof AiError ? err.userMessage : "Falha inesperada ao gerar a abordagem." };
  }

  const out = result.data;
  const serviceId = serviceIdFromCode(out.service, services ?? []);
  const { error } = await supabase.from("outreach_messages").insert({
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
  });
  if (error) return { message: "A IA respondeu, mas não foi possível salvar o rascunho." };
  refresh(company.id);
  return { ok: true, message: `Rascunho criado (${channel === "whatsapp" ? "WhatsApp" : channel === "email" ? "e-mail" : "ligação"}) · custo US$ ${result.cost.toFixed(4)}. Revise e aprove.` };
}

export async function saveOutreachAction(_p: FormState, fd: FormData): Promise<FormState> {
  const user = await getActionUser();
  if (!user) return { message: SESSION };
  const id = uuidSchema.safeParse(fd.get("id"));
  if (!id.success) return { message: "Abordagem inválida." };
  const parsed = editOutreachSchema.safeParse({ subject: fd.get("subject") ?? "", content: fd.get("content") ?? "" });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data: cur } = await supabase.from("outreach_messages").select("company_id, channel, status, company:companies(phone_normalized)").eq("id", id.data).maybeSingle();
  if (!cur) return { message: "Abordagem não encontrada." };
  if (cur.status === "sent") return { message: "Mensagem já enviada não pode ser alterada." };
  const { error } = await supabase.from("outreach_messages").update({
    subject: parsed.data.subject || null,
    content: parsed.data.content,
    warnings: [channelWarning(cur.channel as Channel, cur.company?.phone_normalized ?? null), ...checkMessage(parsed.data.content, cur.channel as Channel)].filter((x): x is string => Boolean(x)),
  }).eq("id", id.data);
  if (error) return { message: "Não foi possível salvar." };
  refresh(cur.company_id);
  return { ok: true, message: cur.status === "approved" ? "Texto salvo. Como mudou, voltou para rascunho: aprove de novo." : "Texto salvo." };
}

export async function decideOutreachAction(_p: FormState, fd: FormData): Promise<FormState> {
  const user = await getActionUser();
  if (!user) return { message: SESSION };
  const id = uuidSchema.safeParse(fd.get("id"));
  const decision = String(fd.get("decision") ?? "");
  if (!id.success || !["approve", "reject", "reopen", "sent", "no_whatsapp"].includes(decision)) return { message: "Ação inválida." };

  const supabase = await createClient();
  const { data: msg } = await supabase.from("outreach_messages").select("company_id, channel, content, status, service_id").eq("id", id.data).maybeSingle();
  if (!msg) return { message: "Abordagem não encontrada." };

  if (decision === "sent") {
    if (msg.status !== "approved") return { message: "Aprove a mensagem antes de marcar como enviada." };
    const { error } = await supabase.from("outreach_messages").update({ status: "sent", sent_at: new Date().toISOString() }).eq("id", id.data);
    if (error) return { message: error.code === "23514" ? error.message : "Não foi possível marcar como enviada." };
    const dealId = await advanceDeal(msg.company_id, "contacted", { create: true, serviceId: msg.service_id, userId: user.id });
    await supabase.from("interactions").insert({
      company_id: msg.company_id, deal_id: dealId, channel: msg.channel === "phone" ? "phone" : msg.channel,
      type: msg.channel === "phone" ? "call" : "message", direction: "outbound", content: msg.content,
    });
    refresh(msg.company_id);
    return { ok: true, message: "Registrado como enviada. A oportunidade foi para “Contato realizado”." };
  }

  const status = decision === "approve" ? "approved" : decision === "reject" || decision === "no_whatsapp" ? "rejected" : "draft";
  const reason = decision === "no_whatsapp" ? "Número sem WhatsApp" : String(fd.get("reason") ?? "").trim().slice(0, 300) || null;
  const { error } = await supabase.from("outreach_messages")
    .update({ status, rejected_reason: status === "rejected" ? reason : null }).eq("id", id.data);
  if (error) return { message: error.code === "23514" ? error.message : "Não foi possível atualizar." };
  if (status === "approved") await advanceDeal(msg.company_id, "outreach_ready", { create: false, serviceId: msg.service_id, userId: user.id });
  refresh(msg.company_id);
  return { ok: true, message: status === "approved" ? "Aprovada. Agora envie pelo botão e marque como enviada." : status === "rejected" ? (decision === "no_whatsapp" ? "Marcada como “número sem WhatsApp”. Gere outra abordagem por ligação ou e-mail." : "Descartada.") : "Voltou para rascunho." };
}
