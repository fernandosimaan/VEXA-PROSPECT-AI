"use server";
import { NO_WHATSAPP_REASON } from "@/lib/bot/rules";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getActionUser } from "@/lib/auth/user";
import { fieldErrors, type FormState } from "@/lib/auth/validation";
import { uuidSchema } from "@/lib/crm/validation";
import { advanceDeal } from "@/lib/crm/deal-flow";
import { channelWarning, checkMessage, editOutreachSchema, type Channel } from "@/lib/sdr/sdr";
import { generateOutreach } from "@/lib/sdr/run";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendApprovedOutreach } from "@/lib/bot/engine";

const SESSION = "Sua sessão expirou. Entre novamente.";

function refresh(companyId?: string | null) {
  revalidatePath("/abordagens");
  revalidatePath("/pipeline");
  if (companyId) revalidatePath(`/empresas/${companyId}`);
}

export async function generateOutreachAction(_p: FormState, fd: FormData): Promise<FormState> {
  const user = await getActionUser();
  if (!user) return { message: SESSION };
  const id = uuidSchema.safeParse(fd.get("company_id"));
  if (!id.success) return { message: "Empresa inválida." };
  const r = await generateOutreach(await createClient(), id.data, { channel: String(fd.get("channel") ?? ""), senderId: user.id });
  if (r.ok) refresh(id.data);
  return { ok: r.ok, message: r.message };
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
    const { error } = await supabase.from("outreach_messages").update({ status: "sent", sent_at: new Date().toISOString(), sent_via: "manual" }).eq("id", id.data);
    if (error) return { message: error.code === "23514" ? error.message : "Não foi possível marcar como enviada." };
    const dealId = await advanceDeal(supabase, msg.company_id, "contacted", { create: true, serviceId: msg.service_id, userId: user.id });
    await supabase.from("interactions").insert({
      company_id: msg.company_id, deal_id: dealId, channel: msg.channel === "phone" ? "phone" : msg.channel,
      type: msg.channel === "phone" ? "call" : "message", direction: "outbound", content: msg.content,
    });
    refresh(msg.company_id);
    return { ok: true, message: "Registrado como enviada. A oportunidade foi para “Contato realizado”." };
  }

  const status = decision === "approve" ? "approved" : decision === "reject" || decision === "no_whatsapp" ? "rejected" : "draft";
  const reason = decision === "no_whatsapp" ? NO_WHATSAPP_REASON : String(fd.get("reason") ?? "").trim().slice(0, 300) || null;
  const { error } = await supabase.from("outreach_messages")
    .update({ status, rejected_reason: status === "rejected" ? reason : null }).eq("id", id.data);
  if (error) return { message: error.code === "23514" ? error.message : "Não foi possível atualizar." };
  if (status === "approved") await advanceDeal(supabase, msg.company_id, "outreach_ready", { create: false, serviceId: msg.service_id, userId: user.id });
  refresh(msg.company_id);
  return { ok: true, message: status === "approved" ? "Aprovada. Agora é só clicar em “Enviar pelo WhatsApp do bot”." : status === "rejected" ? (decision === "no_whatsapp" ? "Marcada como “número sem WhatsApp”. Gere outra abordagem por ligação ou e-mail." : "Descartada.") : "Voltou para rascunho." };
}

/**
 * Envia a abordagem aprovada pelo número do bot, direto do CRM.
 * Sessão e acesso conferidos com o cliente do usuário (RLS); a gravação usa o servidor (conversa, histórico, oportunidade).
 */
export async function sendOutreachAction(_p: FormState, fd: FormData): Promise<FormState> {
  const user = await getActionUser();
  if (!user) return { message: SESSION };
  const id = uuidSchema.safeParse(fd.get("id"));
  if (!id.success) return { message: "Abordagem inválida." };
  const { data: visible } = await (await createClient()).from("outreach_messages").select("company_id").eq("id", id.data).maybeSingle();
  if (!visible) return { message: "Abordagem não encontrada." };

  const r = await sendApprovedOutreach(createAdminClient(), id.data, { userId: user.id, force: fd.get("force") === "1" });
  if (r.status === "sent") {
    refresh(visible.company_id);
    revalidatePath("/bot");
    return { ok: true, message: `Enviada pelo WhatsApp do bot para ${r.company}. Quando responderem, o bot conversa e tudo aparece em Bot WhatsApp.` };
  }
  if (r.status === "confirm") return { message: r.reason, errors: { confirm: "1" } };
  if (r.status === "wait") return { message: `Aguarde ${r.seconds} s para enviar a próxima: espaçar os primeiros contatos protege o número de bloqueio.` };
  return { message: r.reason };
}

