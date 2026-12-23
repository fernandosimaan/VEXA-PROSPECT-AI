"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getActionUser } from "@/lib/auth/user";
import { fieldErrors, type FormState } from "@/lib/auth/validation";
import { uuidSchema } from "@/lib/crm/validation";
import { MANUAL_HOLD_REASON, phoneSchema, MAX_EXTRA_QUOTA, brasiliaClock } from "@/lib/bot/rules";
import { pauseUntil, wakeBot } from "@/lib/bot/engine";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendText, uazConfigured } from "@/lib/bot/uazapi";

const settingsSchema = z.object({
  replies_enabled: z.boolean(),
  outreach_enabled: z.boolean(),
  min_score: z.coerce.number().int().min(0, "Entre 0 e 100.").max(100, "Entre 0 e 100."),
  daily_limit: z.coerce.number().int().min(1, "Mínimo 1.").max(200, "Máximo 200."),
  notify_phones: z.array(phoneSchema).max(5, "No máximo 5 números."),
  ignore_phones: z.array(phoneSchema).max(20, "No máximo 20 números."),
  price_reveal_after: z.coerce.number().int().min(2, "Entre 2 e 10.").max(10, "Entre 2 e 10."),
  human_pause_hours: z.coerce.number().int("Use horas inteiras.").min(1, "Entre 1 e 72 horas.").max(72, "Entre 1 e 72 horas."),
  differentials: z.string().trim().min(10, "Descreva ao menos um diferencial.").max(2000, "Máximo de 2000 caracteres."),
});

export async function saveBotSettingsAction(_p: FormState, fd: FormData): Promise<FormState> {
  const user = await getActionUser();
  if (!user) return { message: "Sua sessão expirou. Entre novamente." };
  if (user.role !== "admin") return { message: "Somente administradores configuram o bot." };
  const values = {
    replies_enabled: fd.get("replies_enabled") === "on", outreach_enabled: fd.get("outreach_enabled") === "on",
    min_score: String(fd.get("min_score") ?? ""), daily_limit: String(fd.get("daily_limit") ?? ""),
    differentials: String(fd.get("differentials") ?? ""),
    price_reveal_after: String(fd.get("price_reveal_after") ?? "3"),
    human_pause_hours: String(fd.get("human_pause_hours") ?? "2"),
    notify_phones: [...new Set(String(fd.get("notify_phones") ?? "").split(/[,;\n]/).map((x) => x.replace(/\D/g, "")).filter(Boolean))],
    ignore_phones: [...new Set(String(fd.get("ignore_phones") ?? "").split(/[,;\n]/).map((x) => x.replace(/\D/g, "")).filter(Boolean))],
  };
  const parsed = settingsSchema.safeParse(values);
  if (!parsed.success) {
    const errors = fieldErrors(parsed.error);
    const phoneErr = Object.keys(errors).find((k) => k.startsWith("notify_phones"));
    if (phoneErr) errors.notify_phones = "Use números com DDI e DDD, ex.: 5561999998888, separados por vírgula.";
    if (Object.keys(errors).some((k) => k.startsWith("ignore_phones"))) errors.ignore_phones = "Use números com DDI e DDD, ex.: 5561999998888, separados por vírgula.";
    return { errors, values: { ...values, notify_phones: values.notify_phones.join(", "), ignore_phones: values.ignore_phones.join(", "), replies_enabled: String(values.replies_enabled), outreach_enabled: String(values.outreach_enabled) } };
  }
  const d = parsed.data;
  if (d.outreach_enabled && d.notify_phones.length === 0) return { errors: { notify_phones: "Informe ao menos um número para receber os avisos antes de ligar os envios." } };

  const supabase = await createClient();
  const { data: cur } = await supabase.from("bot_settings").select("outreach_enabled, enabled_by").eq("id", true).single();
  const { error } = await supabase.from("bot_settings").update({
    ...d, owner_phone: d.notify_phones[0] ?? null, // legado, mantido em sincronia
    // quem liga os envios automáticos responde pela aprovação automática das mensagens
    enabled_by: d.outreach_enabled && !cur?.outreach_enabled ? user.id : (cur?.enabled_by ?? user.id),
  }).eq("id", true);
  if (error) return { message: "Não foi possível salvar." };
  revalidatePath("/bot");
  return { ok: true, message: "Configuração salva." };
}

/** Cota extra de primeiros contatos só para hoje (0–30). Admin. */
export async function setExtraQuotaAction(_p: FormState, fd: FormData): Promise<FormState> {
  const user = await getActionUser();
  if (!user || user.role !== "admin") return { message: "Somente administradores." };
  const extra = Number(String(fd.get("extra_quota") ?? "").trim());
  if (!Number.isInteger(extra) || extra < 0 || extra > MAX_EXTRA_QUOTA) return { errors: { extra_quota: `Use um número inteiro de 0 a ${MAX_EXTRA_QUOTA}.` } };
  const supabase = await createClient();
  const { error } = await supabase.from("bot_settings").update({ extra_quota: extra, extra_quota_on: brasiliaClock(new Date()).date }).eq("id", true);
  if (error) return { message: "Não foi possível salvar." };
  revalidatePath("/bot");
  return { ok: true, message: extra ? `Cota de hoje aumentada em ${extra}.` : "Cota extra de hoje removida." };
}

export async function resumeBotAction(_p: FormState, _fd: FormData): Promise<FormState> {
  void _fd;
  const user = await getActionUser();
  if (!user || user.role !== "admin") return { message: "Somente administradores." };
  const supabase = await createClient();
  const { error } = await supabase.from("bot_settings").update({ paused_reason: null, paused_at: null }).eq("id", true);
  if (error) return { message: "Não foi possível retomar." };
  revalidatePath("/bot");
  return { ok: true, message: "Envios automáticos retomados." };
}

/** Assumir (humano), devolver ao bot ou encerrar uma conversa. */
export async function setConversationStatusAction(fd: FormData): Promise<void> {
  const user = await getActionUser();
  if (!user) return;
  const id = uuidSchema.safeParse(fd.get("id"));
  const status = String(fd.get("status") ?? "");
  if (!id.success || !["bot", "human", "closed"].includes(status)) return;
  const supabase = await createClient();
  const { data: cur } = await supabase.from("conversations").select("status").eq("id", id.data).maybeSingle();
  if (!cur || cur.status === "opted_out") return; // quem pediu para sair não volta para o bot
  if (status === "bot") {
    // devolver ao bot: ele volta e já responde o cliente que ficou esperando (gravação pelo servidor, após a checagem de sessão)
    try { await wakeBot(createAdminClient(), id.data); } catch { /* a conversa volta ao bot mesmo se a resposta falhar */ }
  } else {
    // "Assumir" = sem prazo (o bot só volta pelo botão); "Encerrar" limpa qualquer pausa
    await supabase.from("conversations").update({ status, handoff_reason: status === "human" ? MANUAL_HOLD_REASON : null, bot_paused_until: null }).eq("id", id.data);
  }
  revalidatePath("/bot");
  revalidatePath(`/bot/${id.data}`);
}

const manualSchema = z.object({ id: uuidSchema, text: z.string().trim().min(1, "Escreva a mensagem.").max(2000, "Máximo de 2000 caracteres.") });

/**
 * Responder o cliente pelo CRM (sai pelo número do bot, pela UazAPI — sem IA, sem custo extra).
 * Ao responder, o bot pausa nesta conversa e volta sozinho se a equipe ficar o tempo configurado sem responder.
 */
export async function sendManualMessageAction(_p: FormState, fd: FormData): Promise<FormState> {
  const user = await getActionUser();
  if (!user) return { message: "Sua sessão expirou. Entre novamente." };
  const parsed = manualSchema.safeParse({ id: fd.get("id"), text: fd.get("text") });
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: { text: String(fd.get("text") ?? "") } };
  const { id, text } = parsed.data;
  const supabase = await createClient();
  const { data: conv } = await supabase.from("conversations").select("id, phone, status, handoff_reason, bot_paused_until, company:companies(do_not_contact)").eq("id", id).maybeSingle();
  if (!conv) return { message: "Conversa não encontrada." };
  if (conv.status === "opted_out" || (conv.company as { do_not_contact?: boolean } | null)?.do_not_contact)
    return { message: "Este contato pediu para não receber mensagens.", values: { text } };
  if (!uazConfigured()) return { message: "WhatsApp do bot não configurado no servidor.", values: { text } };

  let externalId: string | null;
  try { externalId = await sendText(conv.phone, text, 800); }
  catch (e) { return { message: `Não foi possível enviar: ${e instanceof Error ? e.message : "erro"}.`, values: { text } }; }

  // gravação pelo servidor (usuários não inserem mensagens diretamente), depois da checagem de sessão
  const db = createAdminClient();
  await db.from("conversation_messages").insert({ conversation_id: conv.id, direction: "outbound", content: text, external_id: externalId, processed: true, sent_by: "human" });
  const manualHold = conv.status === "human" && !conv.bot_paused_until && conv.handoff_reason === MANUAL_HOLD_REASON;
  const { data: cfg } = await db.from("bot_settings").select("human_pause_hours").eq("id", true).maybeSingle();
  await db.from("conversations").update({
    last_outbound_at: new Date().toISOString(), followup_count: 0,
    // o bot pausa e volta sozinho se a equipe ficar o tempo configurado sem responder ("Assumir" segue sem prazo)
    ...(manualHold ? {} : { status: "human", handoff_reason: "A equipe respondeu pelo CRM", bot_paused_until: pauseUntil(cfg?.human_pause_hours) }),
  }).eq("id", conv.id);
  revalidatePath(`/bot/${conv.id}`);
  revalidatePath("/bot");
  return { ok: true };
}
