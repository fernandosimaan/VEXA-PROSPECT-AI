import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { AiError } from "@/lib/ai/core";
import { runAi } from "@/lib/ai/router";
import { advanceDeal } from "@/lib/crm/deal-flow";
import { generateOutreach } from "@/lib/sdr/run";
import { downloadMedia, instanceToken, sendText, uazConfigured } from "@/lib/bot/uazapi";
import { availableSlots, bookMeeting } from "@/lib/agenda/service";
import { filterByPreference, formatSlot, pickOptions, preferenceStart } from "@/lib/agenda/slots";
import { readCompanySite } from "@/lib/auditor/site";
import { keyMatches } from "@/lib/automation/protocol";
import { extractSharedLink, summarizeSite } from "@/lib/bot/site-review";
import {
  botReplySchema, botSystemPrompt, brakeReason, MAX_OBJECTIONS, slotsMessage, leakGuard, MAX_BOT_MESSAGES_PER_HOUR, priceInfoText,
  followupFallback, followupPlan, followupPrompt, followupSchema, parseCall, CALL_FIRST_REPLY, CALL_BACK_REPLY, TEAM, type InboundCall, brasiliaClock, limitToday, inSendWindow, isMobileWhatsApp, isOptOut,
  nextOutboundAt, parseInbound, phoneVariants, splitReply, stripExitPhrases, transcript, typingDelayMs,
  resumeMoment, resumePrompt, RESUME_FALLBACK, todayLabel, DISCOVERY_FALLBACK, discoveryLines, mergeDiscovery,
  MANUAL_HOLD_REASON, TRANSCRIBE_SYSTEM, transcriptionSchema, type Inbound,
  analysisExtras, isAutoReply, questionStreak, isNotOnWhatsApp, isNoWhatsAppRejection, NO_WHATSAPP_REASON,
  NO_INTEREST_FAREWELL, NO_INTEREST_FALLBACK, NO_INTEREST_NOTE, isNoInterestNote, noInterestResumeAt, FOLLOWUP_DELAYS,
  NO_REPLY_FALLBACK, NO_REPLY_NOTE, isNoReplyNote, isDormantNote, noReplyResumeAt,
} from "@/lib/bot/rules";

type Db = SupabaseClient<Database>;
const OPT_OUT_REPLY = "Tudo certo, não vamos mais enviar mensagens para este número. Obrigado e desculpe o incômodo!";

async function settingsOf(db: Db) {
  const { data } = await db.from("bot_settings").select("*").eq("id", true).single();
  if (!data) throw new Error("Configuração do bot não encontrada.");
  return data;
}

async function notifyOwner(db: Db, text: string) {
  const s = await settingsOf(db);
  const phones = partnerPhones(s);
  if (phones.length === 0 || !uazConfigured()) return;
  for (const to of phones) {
    try { await sendText(to, text.slice(0, 1500)); } catch { /* aviso é melhor esforço: um número com falha não impede os outros */ }
  }
}

async function saveOutbound(db: Db, conversationId: string, text: string, externalId: string | null, aiLogId: string | null = null) {
  await db.from("conversation_messages").insert({ conversation_id: conversationId, direction: "outbound", content: text, external_id: externalId, processed: true, sent_by: "bot", ai_log_id: aiLogId });
  await db.from("conversations").update({ last_outbound_at: new Date().toISOString() }).eq("id", conversationId);
}

// ---------------------------------------------------------------- entrada
export type InboundResult = { status: "stored" | "ignored" | "duplicate" | "opted_out" | "unauthorized" | "call" | "team_message"; conversation_id?: string; message_id?: string; reason?: string };

/**
 * Qual empresa é dona deste número? Regra conservadora (evita misturar empresas):
 * - o número do dono (avisos/testes) nunca é vinculado;
 * - se o bot já abordou este número, a empresa abordada;
 * - senão, só se exatamente UMA empresa ativa tiver esse telefone.
 */
/** Números dos sócios (avisos). Aceita o campo legado owner_phone para compatibilidade. */
export function partnerPhones(s: { notify_phones?: string[] | null; owner_phone?: string | null }): string[] {
  const list = s.notify_phones?.length ? s.notify_phones : s.owner_phone ? [s.owner_phone] : [];
  return [...new Set(list)];
}

export async function resolveCompany(db: Db, phone: string, ownerPhones: string | string[] | null): Promise<{ companyId: string | null; contacted: boolean; reason: string }> {
  const variants = phoneVariants(phone);
  const partners = (Array.isArray(ownerPhones) ? ownerPhones : ownerPhones ? [ownerPhones] : []).flatMap(phoneVariants);
  if (variants.some((v) => partners.includes(v))) return { companyId: null, contacted: false, reason: "número de sócio" };
  const { data: matches } = await db.from("companies").select("id").in("phone_normalized", variants).is("archived_at", null).limit(5);
  const ids = (matches ?? []).map((m) => m.id);
  if (ids.length === 0) return { companyId: null, contacted: false, reason: "número sem cadastro" };
  const { data: sent } = await db.from("outreach_messages").select("company_id").in("company_id", ids).eq("status", "sent").eq("channel", "whatsapp");
  const contactedIds = [...new Set((sent ?? []).map((x) => x.company_id))];
  if (contactedIds.length === 1) return { companyId: contactedIds[0], contacted: true, reason: "empresa abordada" };
  if (ids.length === 1 && contactedIds.length === 0) return { companyId: ids[0], contacted: false, reason: "única empresa com o número" };
  return { companyId: null, contacted: false, reason: "número em mais de uma empresa" };
}

/** Negativa definitiva (D-094): fica com o bot, sem retomadas normais, e com 1 contato leve agendado para daqui a 3 semanas. */
async function parkNoInterest(db: Db, conv: { id: string; company_id: string | null }, base: Record<string, unknown>, summary: string) {
  const at = noInterestResumeAt(new Date());
  await db.from("conversations").update({
    ...base, interest: "none", offered_slots: null, offered_at: null, followup_count: 0,
    resume_at: at.toISOString(), resume_note: `${NO_INTEREST_NOTE}${summary ? ` — ${summary}` : ""}`.slice(0, 300),
  }).eq("id", conv.id);
  if (conv.company_id) {
    await db.from("interactions").insert({
      company_id: conv.company_id, channel: "whatsapp", type: "note", direction: "internal",
      content: `Cliente disse que não tem interesse. O bot se despediu ("fico à disposição") e fará 1 contato leve em ${formatSlot(at)}; sem resposta, a conversa encerra.`,
    });
  }
}

type Candidate = { id: string; name: string; phone_normalized: string | null; lead_score: number | null };
const LEAD_PAGE = 100;
const LEAD_MAX_PAGES = 20; // até 2.000 empresas com nota

/** Primeiro lead elegível na ordem de nota (maior primeiro), percorrendo os candidatos em páginas. */
async function nextLead(db: Db, minScore: number, partners: Set<string>): Promise<Candidate | undefined> {
  for (let page = 0; page < LEAD_MAX_PAGES; page++) {
    const { data: candidates } = await db.from("companies").select("id, name, phone_normalized, lead_score")
      .is("archived_at", null).eq("do_not_contact", false).gte("lead_score", minScore)
      .order("lead_score", { ascending: false }).order("scored_at").order("id").range(page * LEAD_PAGE, page * LEAD_PAGE + LEAD_PAGE - 1);
    const rows = (candidates ?? []) as Candidate[];
    const mobiles = rows.filter((c) => isMobileWhatsApp(c.phone_normalized));
    if (mobiles.length) {
      const ids = mobiles.map((c) => c.id);
      const phones = [...new Set(mobiles.flatMap((c) => phoneVariants(c.phone_normalized!)))];
      const [{ data: sent }, { data: convs }, { data: rejected }] = await Promise.all([
        db.from("outreach_messages").select("company_id").in("company_id", ids).eq("status", "sent"),
        db.from("conversations").select("company_id, phone").in("phone", phones),
        db.from("outreach_messages").select("company_id, rejected_reason").in("company_id", ids).eq("channel", "whatsapp").eq("status", "rejected"),
      ]);
      const used = new Set((sent ?? []).map((x) => x.company_id));
      // número sem WhatsApp (marcado no CRM ou detectado num envio): nunca tentar de novo (D-096)
      for (const x of rejected ?? []) if (isNoWhatsAppRejection(x.rejected_reason)) used.add(x.company_id);
      const busyPhones = new Set((convs ?? []).map((x) => x.phone));
      const sentPhones = new Set(mobiles.filter((c) => used.has(c.id)).flatMap((c) => phoneVariants(c.phone_normalized!)));
      // nunca o número do dono; nunca um telefone que já tem conversa ou já recebeu abordagem (mesmo em outra empresa)
      const lead = mobiles.find((c) => {
        const v = phoneVariants(c.phone_normalized!);
        return !used.has(c.id) && !v.some((x) => busyPhones.has(x) || sentPhones.has(x) || partners.has(x));
      });
      if (lead) return lead;
    }
    if (rows.length < LEAD_PAGE) return undefined;
  }
  return undefined;
}

/** Números que o bot nunca responde: sócios (avisos) + lista "não responder" da configuração. */
function ignoredPhone(s: { notify_phones?: string[] | null; owner_phone?: string | null; ignore_phones?: string[] | null }, phone: string): boolean {
  const list = [...partnerPhones(s as never), ...(s.ignore_phones ?? [])].flatMap(phoneVariants);
  return phoneVariants(phone).some((v) => list.includes(v));
}

/** Compara o token da instância em tempo constante (não revela quantos caracteres acertou). */
function tokenOk(received: string | null | undefined): boolean {
  const expected = instanceToken();
  return !!expected && keyMatches(received ?? null, expected);
}

/** Grava a mensagem recebida (sem IA). Valida o token da instância e ignora o que não é conversa. */
export async function handleInbound(db: Db, body: unknown): Promise<InboundResult> {
  const call = parseCall(body);
  if (call) return handleCall(db, call);
  const p = parseInbound(body);
  if (!p) return { status: "ignored", reason: "payload sem chat/mensagem" };
  if (!tokenOk(p.instanceToken)) return { status: "unauthorized" };
  if (p.kind === "ignore" || !/^\d{10,15}$/.test(p.phone)) return { status: "ignored", reason: "não é mensagem de contato" };
  const s = await settingsOf(db);
  if (ignoredPhone(s, p.phone)) return { status: "ignored", reason: "número na lista de não responder" };
  if (p.fromTeam) return recordTeamMessage(db, p);

  let { data: conv } = await db.from("conversations").select("id, company_id, status, last_inbound_at, bot_paused_until").in("phone", phoneVariants(p.phone)).limit(1).maybeSingle();
  if (!conv) {
    const link = await resolveCompany(db, p.phone, partnerPhones(s));
    const { data: created } = await db.from("conversations")
      .insert({ phone: p.phone, company_id: link.companyId, summary: link.companyId ? null : `Sem vínculo com empresa (${link.reason}).` })
      .select("id, company_id, status, last_inbound_at, bot_paused_until").single();
    conv = created;
  }
  if (!conv) return { status: "ignored", reason: "falha ao abrir conversa" };
  // a equipe parou de responder e a pausa venceu: o bot volta e responde esta mensagem
  if (conv.status === "human" && conv.bot_paused_until && new Date(conv.bot_paused_until) <= new Date()) {
    await db.from("conversations").update({ status: "bot", bot_paused_until: null, handoff_reason: null }).eq("id", conv.id);
    conv = { ...conv, status: "bot", bot_paused_until: null };
  }

  const { data: msg, error } = await db.from("conversation_messages").insert({
    conversation_id: conv.id, direction: "inbound", kind: p.kind, content: p.text || null, external_id: p.messageId, sent_by: "contact",
  }).select("id").single();
  if (error?.code === "23505") return { status: "duplicate", conversation_id: conv.id };
  if (error || !msg) return { status: "ignored", reason: "falha ao gravar" };

  // pipeline, histórico e "não contatar" só para leads que o bot abordou (nunca mexe em cliente que só mandou mensagem)
  const contacted = conv.company_id
    ? Boolean((await db.from("outreach_messages").select("id").eq("company_id", conv.company_id).eq("status", "sent").eq("channel", "whatsapp").limit(1).maybeSingle()).data)
    : false;

  const firstReply = !conv.last_inbound_at;
  // conversa encerrada volta para o bot se a pessoa escrever de novo (quem pediu para sair continua fora)
  await db.from("conversations").update({ last_inbound_at: new Date().toISOString(), followup_count: 0, ...(conv.status === "closed" ? { status: "bot" } : {}) }).eq("id", conv.id);
  if (firstReply && conv.company_id && contacted) {
    const dealId = await advanceDeal(db, conv.company_id, "replied", { create: false, serviceId: null, userId: null });
    await db.from("interactions").insert({ company_id: conv.company_id, deal_id: dealId, channel: "whatsapp", type: "message", direction: "inbound", content: (p.text || `[${p.kind}]`).slice(0, 2000) });
  }

  if (conv.status === "human" && !(p.kind === "text" && isOptOut(p.text))) await alertHumanConversation(db, conv.id, p.phone, conv.company_id, p.text || `[${p.kind === "audio" ? "áudio" : p.kind === "image" ? "imagem" : "mensagem"}]`);

  if (p.kind === "text" && isOptOut(p.text)) {
    await db.from("conversation_messages").update({ processed: true }).eq("id", msg.id);
    await db.from("conversations").update({ status: "opted_out" }).eq("id", conv.id);
    if (conv.company_id && contacted) await db.from("companies").update({ do_not_contact: true }).eq("id", conv.company_id);
    if (s.replies_enabled && conv.status !== "opted_out") {
      try { await saveOutbound(db, conv.id, OPT_OUT_REPLY, await sendText(p.phone, OPT_OUT_REPLY, typingDelayMs(OPT_OUT_REPLY))); } catch { /* registra mesmo sem confirmar */ }
    }
    return { status: "opted_out", conversation_id: conv.id };
  }
  return { status: "stored", conversation_id: conv.id, message_id: p.messageId };
}

// ---------------------------------------------------------------- equipe respondeu pelo celular
const HOUR = 3_600_000;

/** Pausa com prazo, a partir de agora. */
export const pauseUntil = (hours: number | null | undefined, now = new Date()) => new Date(now.getTime() + (hours ?? 2) * HOUR).toISOString();

/**
 * Alguém da equipe respondeu pelo celular, no número do bot: grava a mensagem na conversa (áudio vira texto) e pausa o bot.
 * A pausa vale `human_pause_hours` a partir da última mensagem da equipe; vencida, o bot volta sozinho.
 * "Assumir" no CRM continua sem prazo; quem pediu para sair continua fora; conversa começada pelo celular fica com vocês.
 */
async function recordTeamMessage(db: Db, p: Inbound): Promise<InboundResult> {
  const { data: known } = await db.from("conversation_messages").select("id").eq("external_id", p.messageId).maybeSingle();
  if (known) return { status: "duplicate" };
  const s = await settingsOf(db);
  const now = new Date();
  let { data: conv } = await db.from("conversations").select("id, company_id, status, handoff_reason, bot_paused_until")
    .in("phone", phoneVariants(p.phone)).limit(1).maybeSingle();
  if (!conv) {
    const link = await resolveCompany(db, p.phone, partnerPhones(s));
    const { data: created } = await db.from("conversations").insert({
      phone: p.phone, company_id: link.companyId, status: "human", handoff_reason: "Conversa iniciada pela equipe no celular",
      summary: link.companyId ? null : `Sem vínculo com empresa (${link.reason}).`,
    }).select("id, company_id, status, handoff_reason, bot_paused_until").single();
    conv = created;
  }
  if (!conv) return { status: "ignored", reason: "falha ao abrir conversa" };

  const content = p.kind === "audio" ? await transcribeTeamAudio(db, p.messageId, conv.company_id) : (p.text || null);
  const { error } = await db.from("conversation_messages").insert({
    conversation_id: conv.id, direction: "outbound", kind: p.kind, content, external_id: p.messageId, processed: true, sent_by: "human",
  });
  if (error?.code === "23505") return { status: "duplicate", conversation_id: conv.id };
  if (error) return { status: "ignored", reason: "falha ao gravar" };

  const manualHold = conv.status === "human" && !conv.bot_paused_until && conv.handoff_reason === MANUAL_HOLD_REASON;
  const pause = conv.status === "opted_out" || manualHold || (conv.status === "human" && conv.handoff_reason === "Conversa iniciada pela equipe no celular")
    ? {}
    : { status: "human", bot_paused_until: pauseUntil(s.human_pause_hours, now), handoff_reason: "A equipe respondeu pelo celular" };
  await db.from("conversations").update({
    ...pause, last_outbound_at: now.toISOString(), followup_count: 0, offered_slots: null, offered_at: null,
  }).eq("id", conv.id);
  if (conv.company_id) {
    await db.from("interactions").insert({
      company_id: conv.company_id, channel: "whatsapp", type: "message", direction: "outbound",
      content: (content ?? (p.kind === "audio" ? "[áudio da equipe]" : `[${p.kind}]`)).slice(0, 2000),
    });
  }
  return { status: "team_message", conversation_id: conv.id, message_id: p.messageId };
}

/** Transcreve o áudio que a equipe mandou (Gemini, sem custo). Falhou → grava sem texto (aparece como [áudio]). */
async function transcribeTeamAudio(db: Db, messageId: string, companyId: string | null): Promise<string | null> {
  try {
    const file = await downloadMedia(messageId);
    if (!file) return null;
    const ai = await runAi({
      task: "bot_reply", system: TRANSCRIBE_SYSTEM, prompt: "Transcreva o áudio anexo.", attachments: [file],
      schema: transcriptionSchema, toolName: "transcrever_audio", toolDescription: "Transcrição do áudio da equipe.", maxTokens: 800, companyId,
    }, db);
    return ai.data.text;
  } catch { return null; }
}

/**
 * O bot volta a uma conversa que estava com a equipe e, se o cliente ficou esperando, responde agora.
 * Usado quando a pausa vence (rotina) e quando alguém clica em "Devolver ao bot".
 */
export async function wakeBot(db: Db, conversationId: string): Promise<ProcessResult | { status: "woke" }> {
  const { data: c } = await db.from("conversations").select("id, status, last_inbound_at, last_outbound_at").eq("id", conversationId).maybeSingle();
  if (!c || c.status === "opted_out") return { status: "skipped", reason: "conversa indisponível" };
  await db.from("conversations").update({ status: "bot", bot_paused_until: null, handoff_reason: null }).eq("id", c.id);
  if (!c.last_inbound_at || (c.last_outbound_at && c.last_inbound_at <= c.last_outbound_at)) return { status: "woke" };
  // mensagens do cliente depois da nossa última (relógio do banco nos dois lados): ficaram sem resposta durante a pausa
  const { data: lastOut } = await db.from("conversation_messages").select("created_at")
    .eq("conversation_id", c.id).eq("direction", "outbound").order("created_at", { ascending: false }).limit(1).maybeSingle();
  const { data: waiting } = await db.from("conversation_messages").select("id, external_id")
    .eq("conversation_id", c.id).eq("direction", "inbound").gte("created_at", lastOut?.created_at ?? "1970-01-01T00:00:00Z").order("created_at");
  const last = waiting?.at(-1);
  if (!waiting?.length || !last?.external_id) return { status: "woke" };
  await db.from("conversation_messages").update({ processed: false }).in("id", waiting.map((w) => w.id));
  return processConversation(db, c.id, last.external_id);
}

// ---------------------------------------------------------------- resposta
export type ProcessResult = { status: "replied" | "handoff" | "offered" | "booked" | "later" | "closed" | "skipped" | "error"; reason?: string; parts?: number };
const CLOSE_AFTER_OBJECTIONS = NO_INTEREST_FAREWELL;

/**
 * Responde à conversa (chamado ~8 s depois da mensagem). Se chegou mensagem mais nova, deixa para a próxima chamada
 * (junta mensagens seguidas numa resposta só).
 */
export async function processConversation(db: Db, conversationId: string, externalMessageId: string): Promise<ProcessResult> {
  const s = await settingsOf(db);
  const { data: conv } = await db.from("conversations").select("*").eq("id", conversationId).maybeSingle();
  if (!conv) return { status: "skipped", reason: "conversa não encontrada" };
  const { data: pending } = await db.from("conversation_messages").select("id, external_id, kind, content")
    .eq("conversation_id", conv.id).eq("direction", "inbound").eq("processed", false).order("created_at");
  if (!pending?.length) return { status: "skipped", reason: "nada pendente" };
  if (pending[pending.length - 1].external_id !== externalMessageId) return { status: "skipped", reason: "há mensagem mais nova" };

  // reserva as mensagens (evita duas respostas para o mesmo lote)
  const ids = pending.map((m) => m.id);
  const { data: claimed } = await db.from("conversation_messages").update({ processed: true }).in("id", ids).eq("processed", false).select("id");
  if ((claimed?.length ?? 0) !== ids.length) return { status: "skipped", reason: "já em processamento" };
  if (!s.replies_enabled) return { status: "skipped", reason: "respostas do bot desligadas" };
  if (conv.status !== "bot") return { status: "skipped", reason: `conversa em modo ${conv.status}` };
  if (!uazConfigured()) return { status: "error", reason: "UazAPI não configurada" };

  // anti-abuso: muitas respostas do bot na última hora → pausa e chama a equipe (evita spam, bloqueio do número e consumo da IA)
  const { count: recent } = await db.from("conversation_messages").select("id", { count: "exact", head: true })
    .eq("conversation_id", conv.id).eq("direction", "outbound").eq("sent_by", "bot")
    .gte("created_at", new Date(Date.now() - 3_600_000).toISOString());
  if ((recent ?? 0) >= MAX_BOT_MESSAGES_PER_HOUR) {
    return toHuman(db, { id: conv.id, phone: conv.phone, company_id: conv.company_id }, null, s.enabled_by,
      `Muitas mensagens em pouco tempo (${recent} respostas do bot na última hora)`,
      `⚠️ Bot pausado na conversa com +${conv.phone}: ${recent} respostas na última hora (possível abuso ou conversa travada). Verifique: https://wa.me/${conv.phone}`, "handoff");
  }

  // contexto
  const [{ data: history }, { data: company }, { data: audit }, { data: services }, { data: agenda }, { data: meeting }] = await Promise.all([
    db.from("conversation_messages").select("direction, kind, content, sent_by").eq("conversation_id", conv.id).order("created_at", { ascending: false }).limit(20),
    conv.company_id ? db.from("companies").select("id, name, segment, city").eq("id", conv.company_id).maybeSingle() : Promise.resolve({ data: null }),
    conv.company_id ? db.from("audits").select("summary, observed_facts, opportunities, site_score, site_issues, recommended:services!audits_recommended_service_id_fkey(name)").eq("company_id", conv.company_id).order("version", { ascending: false }).limit(1).maybeSingle() : Promise.resolve({ data: null }),
    db.from("services").select("id, name, description, problems_solved, benefits, price_min, price_max, monthly_min, monthly_max").eq("active", true).order("name"),
    db.from("agenda_settings").select("meeting_minutes").eq("id", true).maybeSingle(),
    conv.meeting_id ? db.from("meetings").select("starts_at, status, meet_link").eq("id", conv.meeting_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const minutes = agenda?.meeting_minutes ?? 30;
  const companyText = company
    ? `${company.name}${company.segment ? ` · ${company.segment}` : ""}${company.city ? ` · ${company.city}` : ""}\nAnálise interna: ${audit?.summary ?? "—"}\nServiço recomendado: ${(audit?.recommended as { name?: string } | null)?.name ?? "—"}${analysisExtras(audit)}`
    : "Contato sem cadastro no CRM (não sabemos qual empresa é; pergunte com naturalidade).";
  const catalog = (services ?? []).map((x) => `- ${x.name}: ${(x.description ?? "").slice(0, 200)}${x.problems_solved ? ` Resolve: ${x.problems_solved.slice(0, 160)}` : ""}${x.benefits ? ` Benefícios: ${x.benefits.slice(0, 160)}` : ""}`).join("\n");
  const offeredIso = Array.isArray(conv.offered_slots) ? (conv.offered_slots as string[]) : [];
  const activeMeeting = meeting && meeting.status === "scheduled" && new Date(meeting.starts_at) > new Date() ? meeting : null;
  // preço: a faixa só entra no contexto da IA quando o cliente já pediu o valor várias vezes (regra em código)
  const priceAsks = conv.price_asks ?? 0;
  const revealAfter = s.price_reveal_after ?? 3;
  const priceAllowed = priceAsks + 1 >= revealAfter; // contando o pedido desta mensagem, se for um
  // resposta automática da empresa (D-095): responde 1 vez só, com mensagem que se explica sozinha
  const autoReply = pending.every((m) => m.kind === "text" && isAutoReply(m.content));
  if (autoReply) {
    const autoInbound = (history ?? []).filter((m) => m.direction === "inbound" && isAutoReply(m.content)).length;
    if (autoInbound > pending.length) {
      return { status: "skipped", reason: "resposta automática repetida (já respondida uma vez)" };
    }
  }
  const siteReview = await reviewSharedLink(db, conv, pending.map((m) => m.content ?? "").join("\n"));
  const objectionsLeft = Math.max(0, MAX_OBJECTIONS - (conv.objection_count ?? 0));
  const callAttempts = await countCalls(db, conv.id);

  const lastMedia = [...pending].reverse().find((m) => m.kind === "audio" || m.kind === "image");
  const attachments = [];
  if (lastMedia?.external_id) {
    try { const f = await downloadMedia(lastMedia.external_id); if (f) attachments.push(f); } catch { /* segue sem o arquivo */ }
  }

  let ai;
  try {
    ai = await runAi({
      task: "bot_reply",
      system: botSystemPrompt({
        catalog, company: companyText, objectionsLeft, meetingMinutes: minutes,
        offered: offeredIso.map((x) => formatSlot(new Date(x))),
        meeting: activeMeeting ? formatSlot(new Date(activeMeeting.starts_at)) : null, callAttempts,
        siteReview, differentials: s.differentials,
        today: todayLabel(new Date()),
        discovery: mergeDiscovery(conv.discovery),
        autoReply,
        questionStreak: questionStreak(history ?? []),
        resume: conv.resume_at && !isDormantNote(conv.resume_note) ? `${formatSlot(new Date(conv.resume_at)).split(" às ")[0]}${conv.resume_note ? ` (${conv.resume_note})` : ""}` : null,
        priceAsks, priceRevealAfter: revealAfter,
        priceInfo: priceAllowed ? priceInfoText((services ?? []).map((x) => ({ name: x.name, price_min: x.price_min, price_max: x.price_max, monthly_min: x.monthly_min, monthly_max: x.monthly_max }))) : null,
      }),
      prompt: `Conversa até agora (mais antiga primeiro):\n${transcript([...(history ?? [])].reverse())}\n\nResponda à(s) última(s) mensagem(ns) do cliente.${attachments.length ? " O arquivo anexo é a última mídia enviada pelo cliente." : ""}`,
      attachments,
      schema: botReplySchema,
      toolName: "responder_cliente",
      toolDescription: "Resposta do assistente da Vexa no WhatsApp.",
      maxTokens: 700,
      companyId: conv.company_id,
    }, db);
  } catch (err) {
    const why = err instanceof AiError ? err.userMessage : "falha inesperada";
    return toHuman(db, conv, company?.name ?? null, s.enabled_by, `Bot não conseguiu responder: ${why}`, `⚠️ Bot da Vexa não conseguiu responder ${company?.name ?? conv.phone} (${why}). Assuma: https://wa.me/${conv.phone}`, "error");
  }

  const r = ai.data;
  const name = company?.name ?? conv.phone;
  // horários só quando o cliente aceitou (ou pediu): nada de lista de horários depois de pergunta de preço ou de "não quero reunião"
  if (r.action === "offer_meeting" && !r.client_accepted_meeting && !activeMeeting) {
    r.action = "none";
    if (/hor[aá]rio/i.test(r.reply)) r.reply = DISCOVERY_FALLBACK;
  }
  // recusar a reunião não é objeção: a conversa continua por aqui (não conta para o encerramento)
  if (r.meeting_refused) r.objection = false;
  // última barreira contra vazamento: nada de nota, análise interna, instruções, sistemas ou telefones da equipe
  const newPriceAsks = priceAsks + (r.asked_price ? 1 : 0);
  // valor só passa se este turno for de fato um pedido que atingiu o limite
  r.reply = stripExitPhrases(r.reply);
  const guard = leakGuard(r.reply, partnerPhones(s), { allowPrice: r.asked_price && newPriceAsks >= revealAfter });
  if (newPriceAsks !== priceAsks) await db.from("conversations").update({ price_asks: newPriceAsks }).eq("id", conv.id);
  if (guard.blocked) {
    r.reply = guard.text;
    r.summary = `${r.summary ? `${r.summary} ` : ""}[resposta da IA bloqueada: ${guard.blocked}]`.slice(0, 600);
  }
  const send = async (text: string) => {
    let n = 0;
    for (const part of splitReply(text)) { await saveOutbound(db, conv.id, part, await sendText(conv.phone, part, typingDelayMs(part)), ai.logId); n++; }
    return n;
  };
  // o que o cliente contou do negócio: soma ao que já estava (vai para as notas da reunião e para os avisos)
  const known = mergeDiscovery(conv.discovery, r.discovery);
  const knownText = discoveryLines(known).join("\n");
  const base = {
    summary: r.summary || conv.summary, interest: r.interest, discovery: known,
    // marcar, transferir ou encerrar cancela a retomada combinada; conversa normal mantém
    // o contato leve pós-"não" (D-094) cai assim que o cliente volta a conversar
    // cliente voltou a falar: o contato agendado pós-"não"/pós-silêncio cai (D-094/D-100) e o ciclo recomeça
    ...(isDormantNote(conv.resume_note) || (conv.resume_at && r.action !== "none" && r.action !== "later") ? { resume_at: null, resume_note: null } : {}),
  };

  try {
    // objeções: o limite é garantido pelo código, não só pela IA
    if (r.objection && objectionsLeft === 0 && r.action !== "offer_meeting" && r.action !== "book" && r.action !== "later") {
      const parts = await send(CLOSE_AFTER_OBJECTIONS);
      await parkNoInterest(db, conv, { ...base, interest: "none", objection_count: (conv.objection_count ?? 0) + 1 }, r.summary);
      return { status: "closed", parts };
    }
    const objectionCount = (conv.objection_count ?? 0) + (r.objection ? 1 : 0);

    if (r.action === "handoff") {
      const parts = await send(r.reply);
      return toHuman(db, conv, company?.name ?? null, s.enabled_by, r.handoff_reason || "Transferido pelo bot",
        `🔔 Assumir conversa — ${name}\nMotivo: ${r.handoff_reason || "pedido do cliente"}\nResumo: ${r.summary}\nInteresse: ${r.interest}${knownText ? `\nO que já sabemos:\n${knownText}` : ""}\nAbrir: https://wa.me/${conv.phone}`,
        "handoff", parts, { ...base, objection_count: objectionCount });
    }

    if (r.action === "call_request") {
      const parts = await send(r.reply || CALL_BACK_REPLY);
      return toHuman(db, conv, company?.name ?? null, s.enabled_by, "Cliente pediu ligação",
        callNotice(name, conv.phone, r.summary, callAttempts), "handoff", parts, { ...base, objection_count: objectionCount }, `Ligar para ${name}`);
    }

    if (r.action === "later") {
      const at = resumeMoment(r.time_preference, new Date());
      const parts = await send(r.reply);
      const note = `${r.time_preference || "mais adiante"}${r.summary ? ` — ${r.summary}` : ""}`.slice(0, 300);
      await db.from("conversations").update({
        ...base, objection_count: objectionCount, offered_slots: null, offered_at: null,
        resume_at: at.toISOString(), resume_note: note, followup_count: 0,
      }).eq("id", conv.id);
      if (conv.company_id) {
        await db.from("interactions").insert({
          company_id: conv.company_id, channel: "whatsapp", type: "note", direction: "internal",
          content: `Pediu para conversar depois (${r.time_preference || "sem época definida"}). O bot retoma sozinho em ${formatSlot(at)}.`,
        });
      }
      return { status: "later", parts };
    }

    if (r.action === "close") {
      const parts = await send(r.reply);
      // "não" sem reunião marcada: não encerra de vez — 1 contato leve daqui a 3 semanas (D-094)
      if (!activeMeeting && !conv.meeting_id && r.interest === "none") {
        await parkNoInterest(db, conv, { ...base, objection_count: objectionCount }, r.summary);
        return { status: "closed", parts };
      }
      await db.from("conversations").update({ ...base, objection_count: objectionCount, status: "closed", offered_slots: null }).eq("id", conv.id);
      return { status: "closed", parts };
    }

    if (r.action === "book" && !activeMeeting) {
      const chosen = r.slot_choice >= 1 ? offeredIso[r.slot_choice - 1] : undefined;
      if (chosen) {
        const booked = await bookMeeting(db, {
          start: new Date(chosen), title: `Diagnóstico gratuito · Vexa Flows × ${company?.name ?? "Contato WhatsApp"}`.slice(0, 200),
          notes: `Marcada pelo bot. Resumo: ${r.summary}${knownText ? `\nO que o cliente contou:\n${knownText}` : ""}`.slice(0, 2000),
          companyId: conv.company_id, conversationId: conv.id, phone: conv.phone, source: "bot",
        });
        if (booked.ok) {
          const when = formatSlot(booked.start);
          const parts = await send(`Diagnóstico gratuito confirmado: ${when} (${minutes} min) com a ${TEAM}.${booked.meetLink ? `\nLink do Google Meet: ${booked.meetLink}` : ""}\nVou te lembrar 2 horas antes. Até lá!`);
          await db.from("conversations").update({ ...base, interest: "high", objection_count: objectionCount, meeting_id: booked.meetingId, offered_slots: null, offered_at: null }).eq("id", conv.id);
          if (conv.company_id) await advanceDeal(db, conv.company_id, "meeting_scheduled", { create: true, serviceId: null, userId: s.enabled_by });
          await notifyOwner(db, `📅 Reunião marcada pelo bot — ${name}\n${when} (${minutes} min)\n${booked.meetLink ?? ""}\nResumo: ${r.summary}${knownText ? `\nO que o cliente contou:\n${knownText}` : ""}\nWhatsApp: https://wa.me/${conv.phone}`);
          return { status: "booked", parts };
        }
        if (booked.reason === "google") {
          const parts = await send(`Tive um problema para confirmar na agenda agora. A ${TEAM} vai confirmar o horário com você por aqui em instantes.`);
          return toHuman(db, conv, company?.name ?? null, s.enabled_by, `Falha ao marcar reunião: ${booked.message}`,
            `⚠️ Bot não conseguiu marcar a reunião de ${name} (${booked.message}). Cliente escolheu ${formatSlot(new Date(chosen))}. https://wa.me/${conv.phone}`, "handoff", parts, base);
        }
        return offer(db, conv.id, send, base, objectionCount, minutes, "", "Esse horário acabou de ser ocupado. Tenho estes livres", name, s.enabled_by, conv, company?.name ?? null);
      }
      // escolha inválida: reoferece
      return offer(db, conv.id, send, base, objectionCount, minutes, r.time_preference, "Para confirmar, escolha um destes horários", name, s.enabled_by, conv, company?.name ?? null);
    }

    if ((r.action === "offer_meeting" || r.action === "book") && !activeMeeting) {
      await send(r.reply);
      return offer(db, conv.id, send, base, objectionCount, minutes, r.time_preference, undefined, name, s.enabled_by, conv, company?.name ?? null);
    }

    const parts = await send(r.reply);
    await db.from("conversations").update({ ...base, objection_count: objectionCount }).eq("id", conv.id);
    return { status: "replied", parts };
  } catch (e) {
    return { status: "error", reason: e instanceof Error ? e.message : "falha no envio" };
  }
}

type Conv = { id: string; phone: string; company_id: string | null };

/** Calcula e envia até 3 horários livres; respeita a preferência do cliente quando possível. */
async function offer(
  db: Db, convId: string, send: (t: string) => Promise<number>, base: Record<string, unknown>, objectionCount: number,
  minutes: number, preference: string, intro: string | undefined, name: string, assignee: string | null, conv: Conv, companyName: string | null,
): Promise<ProcessResult> {
  const now = new Date();
  let slots: Date[];
  // "janeiro", "depois do carnaval", "dia 12/01"...: a busca começa na época pedida
  try { slots = await availableSlots(db, { from: preferenceStart(preference, now) }); } catch (e) {
    const parts = await send("Vou pedir para a nossa equipe te mandar os horários disponíveis por aqui em instantes.");
    return toHuman(db, conv, companyName, assignee, `Agenda indisponível ao oferecer horários (${e instanceof Error ? e.message : "erro"})`,
      `⚠️ Agenda indisponível — ${name} quer marcar reunião. Verifique a conexão do Google Agenda no CRM. https://wa.me/${conv.phone}`, "handoff", parts, base);
  }
  let preferred = filterByPreference(slots, preference, now);
  if (preference && !preferred.length && slots.length) {
    // nada no período (ex.: as próximas quintas são feriado/véspera): procura a mesma preferência mais adiante
    const later = await availableSlots(db, { from: new Date(slots[slots.length - 1].getTime() + 86_400_000) }).catch(() => [] as Date[]);
    const again = filterByPreference(later, preference, now);
    if (again.length) { slots = later; preferred = again; }
  }
  const options = pickOptions(preferred.length ? preferred : slots);
  if (!options.length) {
    const parts = await send("No momento não tenho horários livres na agenda. Nossa equipe vai combinar um horário com você por aqui.");
    return toHuman(db, conv, companyName, assignee, "Sem horários livres na agenda", `⚠️ Sem horários livres para ${name}. Libere horários na Agenda do CRM. https://wa.me/${conv.phone}`, "handoff", parts, base);
  }
  const head = intro ?? (preference && !preferred.length ? "Nesse período não tenho horário livre, mas tenho estes" : preference ? "Tenho estes horários" : "Tenho estes horários livres");
  const parts = await send(slotsMessage(options.map(formatSlot), minutes, head));
  await db.from("conversations").update({ ...base, objection_count: objectionCount, offered_slots: options.map((d) => d.toISOString()), offered_at: now.toISOString() }).eq("id", convId);
  return { status: "offered", parts };
}

/** Passa a conversa para um humano: status, tarefa urgente e aviso aos sócios. */
async function toHuman(
  db: Db, conv: Conv, companyName: string | null, assignee: string | null, reason: string, notice: string,
  status: "handoff" | "error", parts = 0, extra: Record<string, unknown> = {}, taskTitle?: string,
): Promise<ProcessResult> {
  await db.from("conversations").update({ ...extra, status: "human", handoff_reason: reason.slice(0, 300) }).eq("id", conv.id);
  const summary = typeof extra.summary === "string" && extra.summary ? ` Resumo: ${extra.summary}` : "";
  await handoffTask(db, conv.company_id, companyName ?? conv.phone, `${reason}.${summary}`, assignee, taskTitle);
  await notifyOwner(db, notice);
  return status === "error" ? { status: "error", reason } : { status: "handoff", parts };
}

async function handoffTask(db: Db, companyId: string | null, name: string, description: string, assignee: string | null, title?: string) {
  const due = new Date(`${brasiliaClock(new Date()).date}T23:59:00-03:00`).toISOString();
  await db.from("tasks").insert({ title: (title ?? `Assumir conversa no WhatsApp: ${name}`).slice(0, 200), description: description.slice(0, 1000), company_id: companyId, priority: "urgent", due_date: due, assigned_to: assignee });
}

// ---------------------------------------------------------------- primeiro contato automático
export type TickResult = { status: "sent" | "skipped" | "paused" | "error"; reason?: string; company?: string };

/** No máximo um primeiro contato por chamada, dentro das regras anti-bloqueio. */
export async function outreachTick(db: Db, now = new Date()): Promise<TickResult> {
  const s = await settingsOf(db);
  if (!s.outreach_enabled) return { status: "skipped", reason: "envios automáticos desligados" };
  if (s.paused_reason) return { status: "paused", reason: s.paused_reason };
  if (!s.enabled_by) return { status: "skipped", reason: "sem administrador responsável pela aprovação automática" };
  if (!uazConfigured()) return { status: "error", reason: "UazAPI não configurada" };
  if (!inSendWindow(now)) return { status: "skipped", reason: "fora da janela (dias úteis 9h–12h e 13h–18h, sem feriados)" };
  if (s.next_outbound_at && new Date(s.next_outbound_at) > now) return { status: "skipped", reason: "aguardando intervalo" };

  const today = brasiliaClock(now).date;
  const dayStart = new Date(`${today}T00:00:00-03:00`).toISOString();
  const [{ count: sentToday }, { data: recent }, { count: optOuts }] = await Promise.all([
    db.from("outreach_messages").select("id", { count: "exact", head: true }).eq("status", "sent").in("sent_via", ["bot", "crm"]).gte("sent_at", dayStart),
    db.from("outreach_messages").select("status, rejected_reason").eq("auto_approved", true).in("status", ["sent", "rejected"]).order("updated_at", { ascending: false }).limit(3),
    db.from("conversations").select("id", { count: "exact", head: true }).eq("status", "opted_out").gte("updated_at", dayStart),
  ]);
  // número sem WhatsApp é problema do número, não da conexão: não conta para o freio (D-096)
  const errors = (recent ?? []).filter((m) => m.status === "rejected" && m.rejected_reason?.startsWith("Falha de envio") && !isNotOnWhatsApp(m.rejected_reason)).length;
  const brake = brakeReason((recent ?? []).length === 3 ? errors : 0, optOuts ?? 0);
  if (brake) {
    await db.from("bot_settings").update({ paused_reason: brake, paused_at: now.toISOString() }).eq("id", true);
    await notifyOwner(db, `⛔ Envios automáticos do bot pausados: ${brake} Reative em Bot WhatsApp no CRM.`);
    return { status: "paused", reason: brake };
  }
  const limit = limitToday(s, today);
  if ((sentToday ?? 0) >= limit) return { status: "skipped", reason: `limite do dia atingido (${limit})` };

  // reserva o horário (evita dois envios simultâneos)
  const claim = db.from("bot_settings").update({ next_outbound_at: nextOutboundAt(now).toISOString() }).eq("id", true);
  const { data: claimed } = await (s.next_outbound_at ? claim.lte("next_outbound_at", now.toISOString()) : claim.is("next_outbound_at", null)).select("id");
  if (!claimed?.length) return { status: "skipped", reason: "outro envio em andamento" };

  // próximo lead: nota ≥ mínimo, celular, sem "não contatar", nunca abordado e sem conversa.
  // Percorre os candidatos em páginas de 100 (antes só olhava os 50 primeiros: quando todos já tinham sido abordados,
  // o bot parava mesmo havendo leads elegíveis mais abaixo — D-103).
  const partners = new Set(partnerPhones(s).flatMap(phoneVariants));
  const lead = await nextLead(db, s.min_score, partners);
  if (!lead) return { status: "skipped", reason: "nenhum lead elegível agora" };

  // rascunho: reaproveita um de WhatsApp ainda não enviado; senão gera (modo bot)
  let { data: draft } = await db.from("outreach_messages").select("id, content, service_id")
    .eq("company_id", lead.id).eq("channel", "whatsapp").in("status", ["draft", "approved"]).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!draft) {
    const g = await generateOutreach(db, lead.id, { channel: "whatsapp", senderId: s.enabled_by, botMode: true });
    if (!g.ok || !g.outreachId) return { status: "error", reason: `SDR: ${g.message}`, company: lead.name };
    ({ data: draft } = await db.from("outreach_messages").select("id, content, service_id").eq("id", g.outreachId).single());
  }
  if (!draft) return { status: "error", reason: "rascunho não encontrado", company: lead.name };

  // sem frase de "saída" ("se não fizer sentido, é só me avisar"): o texto enviado é o mesmo que fica registrado
  const content = stripExitPhrases(draft.content);
  const { error: apErr } = await db.from("outreach_messages").update({ status: "approved", approved_by: s.enabled_by, auto_approved: true, ...(content !== draft.content ? { content } : {}) }).eq("id", draft.id);
  if (apErr) return { status: "error", reason: `aprovação automática: ${apErr.message}`, company: lead.name };

  let externalId: string | null = null;
  try {
    externalId = await sendText(lead.phone_normalized!, content, typingDelayMs(content));
  } catch (e) {
    const msg = e instanceof Error ? e.message : "erro";
    if (isNotOnWhatsApp(msg)) {
      // problema do número: marca, registra na empresa e libera o próximo lead já na próxima rodada (sem acionar o freio)
      await db.from("outreach_messages").update({ status: "rejected", rejected_reason: `${NO_WHATSAPP_REASON} (verificado no envio)` }).eq("id", draft.id);
      await db.from("bot_settings").update({ next_outbound_at: now.toISOString() }).eq("id", true);
      await db.from("interactions").insert({ company_id: lead.id, channel: "whatsapp", type: "note", direction: "internal",
        content: "O número cadastrado não tem WhatsApp. O bot não vai tentar de novo; aborde por ligação ou e-mail." });
      return { status: "skipped", reason: `número sem WhatsApp (${lead.name}); segue para o próximo lead`, company: lead.name };
    }
    await db.from("outreach_messages").update({ status: "rejected", rejected_reason: `Falha de envio: ${msg}`.slice(0, 300) }).eq("id", draft.id);
    return { status: "error", reason: msg, company: lead.name };
  }

  await db.from("outreach_messages").update({ status: "sent", sent_at: new Date().toISOString(), sent_via: "bot" }).eq("id", draft.id);
  const { data: conv } = await db.from("conversations").insert({ phone: lead.phone_normalized!, company_id: lead.id }).select("id").single();
  if (conv) await saveOutbound(db, conv.id, content, externalId);
  const dealId = await advanceDeal(db, lead.id, "contacted", { create: true, serviceId: draft.service_id, userId: s.enabled_by });
  await db.from("interactions").insert({ company_id: lead.id, deal_id: dealId, channel: "whatsapp", type: "message", direction: "outbound", content });
  if (!s.warmup_started_on) await db.from("bot_settings").update({ warmup_started_on: today }).eq("id", true);
  return { status: "sent", company: lead.name };
}

// ---------------------------------------------------------------- envio da abordagem aprovada pelo CRM
export type ManualSendResult =
  | { status: "sent"; company: string }
  | { status: "confirm"; reason: string }
  | { status: "wait"; seconds: number }
  | { status: "error"; reason: string };

/** Espaço mínimo entre primeiros contatos pelo número do bot (evita rajada de mensagens = risco de bloqueio). */
export const MANUAL_GAP_MS = 60_000;

/**
 * Envia, pelo número do bot, uma abordagem de WhatsApp já aprovada por alguém da equipe (botão no CRM).
 * Mesmas proteções do envio automático: não contatar, quem pediu para sair, número de sócio, 1 minuto entre envios.
 * Limite diário do aquecimento e horário comercial viram aviso com "enviar mesmo assim" (`force`).
 * Depois do envio, a conversa fica com o bot (ele responde o cliente) e a oportunidade vai para "Contato realizado".
 */
export async function sendApprovedOutreach(db: Db, outreachId: string, opts: { userId: string; force?: boolean; now?: Date }): Promise<ManualSendResult> {
  const now = opts.now ?? new Date();
  const fail = (reason: string): ManualSendResult => ({ status: "error", reason });
  if (!uazConfigured()) return fail("O WhatsApp do bot não está configurado.");
  const { data: m } = await db.from("outreach_messages")
    .select("id, company_id, channel, content, status, service_id").eq("id", outreachId).maybeSingle();
  if (!m) return fail("Abordagem não encontrada.");
  if (m.channel !== "whatsapp") return fail("Só mensagens de WhatsApp saem pelo CRM.");
  if (m.status !== "approved") return fail(m.status === "sent" ? "Essa mensagem já foi enviada." : "Aprove a mensagem antes de enviar.");
  const { data: company } = await db.from("companies").select("name, phone_normalized, do_not_contact").eq("id", m.company_id).maybeSingle();
  if (!company) return fail("Empresa não encontrada.");
  if (company.do_not_contact) return fail("Empresa marcada como “não contatar”.");
  const phone = company.phone_normalized;
  if (!phone || !/^\d{10,13}$/.test(phone)) return fail("A empresa não tem um telefone válido.");
  const s = await settingsOf(db);
  const variants = phoneVariants(phone);
  if (partnerPhones(s).flatMap(phoneVariants).some((v) => variants.includes(v))) return fail("Esse é o número de um sócio.");
  const { data: existing } = await db.from("conversations").select("id, status").in("phone", variants).limit(1).maybeSingle();
  if (existing?.status === "opted_out") return fail("Esse contato pediu para não receber mensagens.");

  const { data: last } = await db.from("outreach_messages").select("sent_at")
    .eq("status", "sent").in("sent_via", ["bot", "crm"]).order("sent_at", { ascending: false }).limit(1).maybeSingle();
  const gap = last?.sent_at ? now.getTime() - new Date(last.sent_at).getTime() : Infinity;
  if (gap < MANUAL_GAP_MS) return { status: "wait", seconds: Math.ceil((MANUAL_GAP_MS - gap) / 1000) };

  const today = brasiliaClock(now).date;
  if (!opts.force) {
    if (!inSendWindow(now)) return { status: "confirm", reason: "Fora do horário comercial (dias úteis, 9h–12h e 13h–18h, sem feriados): a mensagem chega fora de hora para a empresa." };
    const { count } = await db.from("outreach_messages").select("id", { count: "exact", head: true })
      .eq("status", "sent").in("sent_via", ["bot", "crm"]).gte("sent_at", new Date(`${today}T00:00:00-03:00`).toISOString());
    const limit = limitToday(s, today);
    if ((count ?? 0) >= limit) {
      return { status: "confirm", reason: `Hoje já saíram ${count} primeiros contatos pelo número do bot. O limite do aquecimento é ${limit} por dia, para o WhatsApp não bloquear o número.` };
    }
  }

  // reserva antes de enviar (clique duplo não manda duas vezes)
  const { data: claimed } = await db.from("outreach_messages").update({ status: "sent", sent_at: now.toISOString(), sent_via: "crm" })
    .eq("id", m.id).eq("status", "approved").select("id");
  if (!claimed?.length) return fail("Essa mensagem já foi enviada.");
  let externalId: string | null;
  try {
    externalId = await sendText(phone, m.content, typingDelayMs(m.content));
  } catch (e) {
    await db.from("outreach_messages").update({ status: "approved", sent_at: null, sent_via: null }).eq("id", m.id);
    return fail(`Não foi possível enviar (${e instanceof Error ? e.message : "erro"}). Se o número não tiver WhatsApp, use “Número sem WhatsApp”.`);
  }

  // conversa com o bot: ele responde quando o cliente escrever
  let convId = existing?.id ?? null;
  if (!convId) {
    const { data: conv } = await db.from("conversations").insert({ phone, company_id: m.company_id }).select("id").single();
    convId = conv?.id ?? null;
  } else if (existing?.status === "closed") {
    await db.from("conversations").update({ status: "bot" }).eq("id", convId);
  }
  if (convId) {
    await db.from("conversation_messages").insert({ conversation_id: convId, direction: "outbound", content: m.content, external_id: externalId, processed: true, sent_by: "human" });
    await db.from("conversations").update({ last_outbound_at: now.toISOString() }).eq("id", convId);
  }
  const dealId = await advanceDeal(db, m.company_id, "contacted", { create: true, serviceId: m.service_id, userId: opts.userId });
  await db.from("interactions").insert({ company_id: m.company_id, deal_id: dealId, channel: "whatsapp", type: "message", direction: "outbound", content: m.content });
  // o envio automático (se ligado) espera o intervalo normal depois deste; o aquecimento começa no 1º envio
  await db.from("bot_settings").update({ next_outbound_at: nextOutboundAt(now).toISOString(), ...(s.warmup_started_on ? {} : { warmup_started_on: today }) }).eq("id", true);
  return { status: "sent", company: company.name };
}

// ---------------------------------------------------------------- retomada de contato
export type FollowupResult = { status: "sent" | "skipped" | "error"; reason?: string; company?: string; closed?: number; woke?: number };

/**
 * Retoma conversas em que o cliente parou de responder (no máximo uma mensagem por chamada).
 * Regras em `followupPlan`: em dias úteis (D-099) — quem conversou: 2 e +4 dias úteis; quem nunca respondeu: 3 e +5;
 * encerra 5 dias úteis após a última tentativa. Nunca para "não contatar", conversa com humano, ou com reunião marcada.
 */
export async function followupTick(db: Db, now = new Date()): Promise<FollowupResult> {
  const s = await settingsOf(db);
  if (!s.replies_enabled) return { status: "skipped", reason: "respostas do bot desligadas" };
  if (!uazConfigured()) return { status: "error", reason: "UazAPI não configurada" };

  // 0) a equipe parou de responder e a pausa venceu: o bot volta sozinho (e responde quem ficou esperando)
  const { data: expired } = await db.from("conversations").select("id")
    .eq("status", "human").not("bot_paused_until", "is", null).lte("bot_paused_until", now.toISOString()).order("bot_paused_until").limit(10);
  let woke = 0;
  for (const c of expired ?? []) { await wakeBot(db, c.id); woke++; }

  if (!inSendWindow(now)) return { status: "skipped", reason: "fora da janela (dias úteis 9h–12h e 13h–18h, sem feriados)", woke };

  // 1) retomadas combinadas que venceram ("me chama em janeiro"): têm prioridade e não ocupam a fila das outras
  const { data: due } = await db.from("conversations")
    .select("id, phone, company_id, resume_at, resume_note, offered_slots")
    .eq("status", "bot").not("resume_at", "is", null).lte("resume_at", now.toISOString()).order("resume_at").limit(20);
  for (const c of due ?? []) {
    let company: { name: string; do_not_contact: boolean } | null = null;
    if (c.company_id) {
      const { data } = await db.from("companies").select("name, do_not_contact").eq("id", c.company_id).maybeSingle();
      company = data;
      if (data?.do_not_contact) { await db.from("conversations").update({ resume_at: null }).eq("id", c.id); continue; }
    }
    // depois do contato leve pós-"não", nenhuma retomada normal: sem resposta, encerra (followupPlan → close)
    const noInterest = isNoInterestNote(c.resume_note);
    const noReply = isNoReplyNote(c.resume_note); // novo contato 1 mês depois do silêncio (D-100): também sem retomadas normais
    const fallback = noInterest ? NO_INTEREST_FALLBACK : noReply ? NO_REPLY_FALLBACK : RESUME_FALLBACK;
    const { data: claimed } = await db.from("conversations").update({ resume_at: null, followup_count: noInterest || noReply ? FOLLOWUP_DELAYS.engaged.length : 0, last_followup_at: now.toISOString() })
      .eq("id", c.id).eq("resume_at", c.resume_at!).eq("status", "bot").select("id");
    if (!claimed?.length) continue;

    const { data: history } = await db.from("conversation_messages").select("direction, kind, content, sent_by")
      .eq("conversation_id", c.id).order("created_at", { ascending: false }).limit(12);
    let text = fallback;
    let logId: string | null = null;
    try {
      const ai = await runAi({
        task: "bot_reply",
        system: resumePrompt({ note: c.resume_note ?? "retomar a conversa", today: todayLabel(now) }),
        prompt: `Empresa: ${company?.name ?? "não identificada"}\nConversa até agora (mais antiga primeiro):\n${transcript([...(history ?? [])].reverse())}`,
        schema: followupSchema, toolName: "retomar_combinado", toolDescription: "Mensagem curta retomando a conversa na data combinada.",
        maxTokens: 300, companyId: c.company_id,
      }, db);
      const g = leakGuard(ai.data.reply, partnerPhones(s));
      text = g.blocked ? fallback : stripExitPhrases(ai.data.reply).slice(0, 400);
      logId = ai.logId;
    } catch { /* usa a mensagem padrão */ }

    const offered = Array.isArray(c.offered_slots) ? (c.offered_slots as string[]) : [];
    if (offered.length) await db.from("conversations").update({ offered_slots: null, offered_at: null }).eq("id", c.id);
    try {
      await saveOutbound(db, c.id, text, await sendText(c.phone, text, typingDelayMs(text)), logId);
    } catch (e) {
      await db.from("conversations").update({ resume_at: c.resume_at }).eq("id", c.id); // tenta de novo na próxima rodada
      return { status: "error", reason: e instanceof Error ? e.message : "falha no envio", company: company?.name, closed: 0 };
    }
    return { status: "sent", company: company?.name ?? c.phone, closed: 0 };
  }

  // 2) cliente parou de responder (conversas sem retomada combinada pendente)
  const { data: convs } = await db.from("conversations")
    .select("id, phone, status, company_id, meeting_id, last_inbound_at, last_outbound_at, followup_count, offered_slots, offered_at, resume_at, resume_note")
    .eq("status", "bot").is("resume_at", null).not("last_outbound_at", "is", null).order("last_outbound_at").limit(100);

  let closed = 0;
  for (const c of convs ?? []) {
    const plan = followupPlan(c, now);
    if (plan.kind === "wait" || plan.kind === "resume") continue;
    if (plan.kind === "close") {
      // 1ª vez sem resposta às retomadas: não encerra de vez — novo contato 1 mês depois (D-100).
      // Encerra de vez: depois desse novo contato, depois do "não" (D-094) ou se já houve reunião.
      if (!c.meeting_id && !isDormantNote(c.resume_note)) {
        const at = noReplyResumeAt(now);
        const { data: parked } = await db.from("conversations").update({
          followup_count: 0, offered_slots: null, offered_at: null, resume_at: at.toISOString(), resume_note: NO_REPLY_NOTE,
          summary: `Sem resposta às retomadas: novo contato em ${formatSlot(at).split(" às ")[0]}.`,
        }).eq("id", c.id).eq("status", "bot").is("resume_at", null).select("id");
        if (parked?.length && c.company_id) {
          await db.from("interactions").insert({ company_id: c.company_id, channel: "whatsapp", type: "note", direction: "internal",
            content: `Cliente não respondeu às retomadas. O bot fará um novo contato em ${formatSlot(at)}; sem resposta, a conversa encerra.` });
        }
        continue;
      }
      await db.from("conversations").update({ status: "closed", offered_slots: null, summary: "Encerrada: cliente não respondeu às retomadas." }).eq("id", c.id).eq("status", "bot");
      closed++;
      continue;
    }
    // já houve reunião marcada nesta conversa: o acompanhamento é da equipe, não do bot
    if (c.meeting_id) continue;
    let company: { name: string; do_not_contact: boolean } | null = null;
    if (c.company_id) {
      const { data } = await db.from("companies").select("name, do_not_contact").eq("id", c.company_id).maybeSingle();
      company = data;
      if (data?.do_not_contact) continue;
    }

    // reserva (evita duas retomadas iguais em chamadas simultâneas)
    const { data: claimed } = await db.from("conversations").update({ followup_count: plan.attempt!, last_followup_at: now.toISOString() })
      .eq("id", c.id).eq("followup_count", c.followup_count ?? 0).eq("status", "bot").select("id");
    if (!claimed?.length) continue;

    const { data: history } = await db.from("conversation_messages").select("direction, kind, content, sent_by")
      .eq("conversation_id", c.id).order("created_at", { ascending: false }).limit(12);
    let text = followupFallback(plan.attempt!, plan.total!, plan.engaged!);
    let logId: string | null = null;
    try {
      const ai = await runAi({
        task: "bot_reply",
        system: followupPrompt({ attempt: plan.attempt!, total: plan.total!, engaged: plan.engaged! }),
        prompt: `Empresa: ${company?.name ?? "não identificada"}\nConversa até agora (mais antiga primeiro):\n${transcript([...(history ?? [])].reverse())}`,
        schema: followupSchema, toolName: "retomar_contato", toolDescription: "Mensagem curta de retomada no WhatsApp.",
        maxTokens: 300, companyId: c.company_id,
      }, db);
      const g = leakGuard(ai.data.reply, partnerPhones(s));
      text = g.blocked ? followupFallback(plan.attempt!, plan.total!, plan.engaged!) : stripExitPhrases(ai.data.reply).slice(0, 400);
      logId = ai.logId;
    } catch { /* usa a mensagem padrão */ }

    // horários oferecidos antes podem ter vencido: some com eles (o cliente pede de novo e o sistema recalcula)
    const offered = Array.isArray(c.offered_slots) ? (c.offered_slots as string[]) : [];
    if (offered.length && offered.some((x) => new Date(x) <= now)) await db.from("conversations").update({ offered_slots: null, offered_at: null }).eq("id", c.id);

    try {
      await saveOutbound(db, c.id, text, await sendText(c.phone, text, typingDelayMs(text)), logId);
    } catch (e) {
      return { status: "error", reason: e instanceof Error ? e.message : "falha no envio", company: company?.name, closed };
    }
    return { status: "sent", company: company?.name ?? c.phone, closed };
  }
  return { status: "skipped", reason: "nenhuma conversa para retomar agora", closed };
}

// ---------------------------------------------------------------- ligações recebidas
const CALL_NOTE = "ligação recebida";
const CALL_WINDOW_MS = 48 * 3_600_000;

/** Ligações recebidas nesta conversa nas últimas 48 h. */
async function countCalls(db: Db, conversationId: string): Promise<number> {
  const { count } = await db.from("conversation_messages").select("id", { count: "exact", head: true })
    .eq("conversation_id", conversationId).eq("direction", "inbound").eq("content", CALL_NOTE)
    .gte("created_at", new Date(Date.now() - CALL_WINDOW_MS).toISOString());
  return count ?? 0;
}

const callNotice = (name: string, phone: string, summary: string | null | undefined, calls: number) =>
  `📞 Ligar para o cliente — ${name}\n${calls ? `Tentou ligar ${calls}x no número do bot e ` : ""}pediu para falar por telefone.\n${summary ? `Resumo: ${summary}\n` : ""}Número: +${phone}\nWhatsApp: https://wa.me/${phone}`;

/**
 * Ligação no número do bot (a IA não atende voz):
 * 1ª ligação → pede para escrever ou mandar áudio; insistiu (2ª ligação em 48 h) → avisa os sócios para ligarem,
 * cria tarefa urgente "Ligar para…" e passa a conversa para humano. Cada ligação conta uma vez (id da chamada).
 * Ligação de um sócio é tratada como a de qualquer contato (igual às mensagens): só nunca é vinculada a empresa.
 */
async function handleCall(db: Db, c: InboundCall): Promise<InboundResult> {
  if (!tokenOk(c.instanceToken)) return { status: "unauthorized" };
  if (!c.relevant) return { status: "ignored", reason: "evento de ligação sem ação" };
  const s = await settingsOf(db);
  if (ignoredPhone(s, c.phone)) return { status: "ignored", reason: "número na lista de não responder" };

  let { data: conv } = await db.from("conversations").select("id, company_id, status, summary").in("phone", phoneVariants(c.phone)).limit(1).maybeSingle();
  if (!conv) {
    const link = await resolveCompany(db, c.phone, partnerPhones(s));
    const { data: created } = await db.from("conversations")
      .insert({ phone: c.phone, company_id: link.companyId, summary: link.companyId ? null : `Sem vínculo com empresa (${link.reason}).` })
      .select("id, company_id, status, summary").single();
    conv = created;
  }
  if (!conv) return { status: "ignored", reason: "falha ao abrir conversa" };
  if (conv.status === "opted_out") return { status: "ignored", reason: "contato pediu para sair" };

  // o mesmo id chega no sinal ao vivo e no registro final: só a primeira vez conta
  const { error } = await db.from("conversation_messages").insert({
    conversation_id: conv.id, direction: "inbound", kind: "other", content: CALL_NOTE, external_id: `call:${c.callId}`, sent_by: "contact", processed: true,
  }).select("id").single();
  if (error?.code === "23505") return { status: "duplicate", conversation_id: conv.id };
  if (error) return { status: "ignored", reason: "falha ao gravar" };
  await db.from("conversations").update({ last_inbound_at: new Date().toISOString(), followup_count: 0, ...(conv.status === "closed" ? { status: "bot" } : {}) }).eq("id", conv.id);

  const calls = await countCalls(db, conv.id);
  const { data: company } = conv.company_id ? await db.from("companies").select("name").eq("id", conv.company_id).maybeSingle() : { data: null };
  const name = company?.name ?? `+${c.phone}`;
  const canReply = s.replies_enabled && uazConfigured();

  if (conv.status === "human") {
    await notifyOwner(db, `📞 ${name} tentou ligar de novo (a conversa já está com vocês).\nWhatsApp: https://wa.me/${c.phone}`);
    return { status: "call", conversation_id: conv.id, reason: "conversa com humano: sócios avisados" };
  }
  if (calls >= 2 || !canReply) {
    if (canReply) {
      const text = CALL_BACK_REPLY;
      try { await saveOutbound(db, conv.id, text, await sendText(c.phone, text, typingDelayMs(text))); } catch { /* o aviso aos sócios segue */ }
    }
    await toHuman(db, { id: conv.id, phone: c.phone, company_id: conv.company_id }, company?.name ?? null, s.enabled_by,
      canReply ? `Cliente insistiu em ligação (${calls}x)` : "Cliente ligou (respostas do bot desligadas)",
      callNotice(name, c.phone, conv.summary, calls), "handoff", 0, {}, `Ligar para ${name}`);
    return { status: "call", conversation_id: conv.id, reason: "sócios avisados para ligar" };
  }
  try { await saveOutbound(db, conv.id, CALL_FIRST_REPLY, await sendText(c.phone, CALL_FIRST_REPLY, typingDelayMs(CALL_FIRST_REPLY))); }
  catch (e) { return { status: "call", conversation_id: conv.id, reason: e instanceof Error ? e.message : "falha no envio" }; }
  return { status: "call", conversation_id: conv.id, reason: "pediu para escrever" };
}

// ---------------------------------------------------------------- lembrete de reunião
export const REMINDER_BEFORE_MS = 2 * 3_600_000;
const REMINDER_MIN_LEAD_MS = 5 * 60_000;
export type ReminderResult = { status: "done"; sent: number; skipped: number; errors: string[] };

export function reminderText(startsAt: Date, minutes: number, meetLink: string | null, now: Date): string {
  const sameDay = formatSlot(startsAt).split(" às ")[0] === formatSlot(now).split(" às ")[0];
  const hour = formatSlot(startsAt).split(" às ")[1];
  return `Oi! Passando para lembrar do seu diagnóstico gratuito ${sameDay ? "hoje" : formatSlot(startsAt).split(" às ")[0]} às ${hour} (${minutes} min).`
    + `${meetLink ? `\nLink do Google Meet: ${meetLink}` : ""}\nSe precisar remarcar, é só me avisar por aqui.`;
}

/**
 * Lembrete pelo WhatsApp 2 h antes de cada reunião marcada (uma vez por reunião).
 * Não envia: reunião cancelada/realizada, sem telefone, a menos de 5 min do início, ou para quem pediu para sair.
 */
export async function meetingReminderTick(db: Db, now = new Date()): Promise<ReminderResult> {
  const out: ReminderResult = { status: "done", sent: 0, skipped: 0, errors: [] };
  if (!uazConfigured()) return { ...out, errors: ["UazAPI não configurada"] };
  const { data: due } = await db.from("meetings")
    .select("id, phone, starts_at, ends_at, meet_link, conversation_id, company_id")
    .eq("status", "scheduled").is("reminder_sent_at", null)
    .gte("starts_at", new Date(now.getTime() + REMINDER_MIN_LEAD_MS).toISOString())
    .lte("starts_at", new Date(now.getTime() + REMINDER_BEFORE_MS).toISOString())
    .order("starts_at").limit(10);

  for (const m of due ?? []) {
    if (!m.phone) { out.skipped++; continue; }
    const variants = phoneVariants(m.phone);
    const { data: conv } = await db.from("conversations").select("id, status").in("phone", variants).limit(1).maybeSingle();
    const { data: company } = m.company_id ? await db.from("companies").select("do_not_contact").eq("id", m.company_id).maybeSingle() : { data: null };
    if (conv?.status === "opted_out" || company?.do_not_contact) { out.skipped++; continue; }

    // reserva: nunca dois lembretes para a mesma reunião
    const { data: claimed } = await db.from("meetings").update({ reminder_sent_at: now.toISOString() }).eq("id", m.id).is("reminder_sent_at", null).select("id");
    if (!claimed?.length) continue;

    const start = new Date(m.starts_at);
    const minutes = Math.round((new Date(m.ends_at).getTime() - start.getTime()) / 60_000);
    const text = reminderText(start, minutes, m.meet_link, now);
    try {
      const externalId = await sendText(m.phone, text, typingDelayMs(text));
      const convId = m.conversation_id ?? conv?.id;
      if (convId) await saveOutbound(db, convId, text, externalId);
      out.sent++;
    } catch (e) {
      await db.from("meetings").update({ reminder_sent_at: null }).eq("id", m.id); // tenta de novo na próxima rodada
      out.errors.push(e instanceof Error ? e.message : "falha no envio");
    }
  }
  return out;
}

// ---------------------------------------------------------------- avaliação do site enviado pelo cliente
/**
 * Se o cliente mandou um site (ou @ do Instagram) nesta leva de mensagens, avalia uma vez e guarda na conversa.
 * Devolve a avaliação mais recente da conversa (ou null). A leitura do site usa as proteções do Auditor.
 */
async function reviewSharedLink(
  db: Db, conv: { id: string; reviewed_url: string | null; site_review: string | null }, text: string,
): Promise<string | null> {
  const link = extractSharedLink(text);
  if (!link) return conv.site_review;
  const key = link.kind === "site" ? link.url : `instagram.com/${link.handle}`;
  if (key === conv.reviewed_url && conv.site_review) return conv.site_review;
  const review = link.kind === "site"
    ? summarizeSite(link.url, await readCompanySite(link.url))
    : `Perfil do Instagram enviado: @${link.handle}. Não é possível abrir automaticamente: pergunte quantos contatos chegam por lá, quanto tempo levam para responder e se perdem vendas por demora.`;
  await db.from("conversations").update({ reviewed_url: key.slice(0, 300), site_review: review, reviewed_at: new Date().toISOString() }).eq("id", conv.id);
  return review;
}

// ---------------------------------------------------------------- aviso: cliente escreveu numa conversa "Com você"
const HUMAN_ALERT_EVERY_MS = 30 * 60_000;

async function alertHumanConversation(db: Db, convId: string, phone: string, companyId: string | null, preview: string) {
  const now = new Date();
  const { data: cur } = await db.from("conversations").select("last_human_alert_at").eq("id", convId).maybeSingle();
  const last = cur?.last_human_alert_at ? new Date(cur.last_human_alert_at).getTime() : 0;
  if (now.getTime() - last < HUMAN_ALERT_EVERY_MS) return;
  // reserva: só quem gravar primeiro avisa (mensagens simultâneas não duplicam o aviso)
  const claim = db.from("conversations").update({ last_human_alert_at: now.toISOString() }).eq("id", convId);
  const { data: claimed } = await (cur?.last_human_alert_at ? claim.eq("last_human_alert_at", cur.last_human_alert_at) : claim.is("last_human_alert_at", null)).select("id");
  if (!claimed?.length) return;
  const { data: company } = companyId ? await db.from("companies").select("name").eq("id", companyId).maybeSingle() : { data: null };
  const domain = process.env.CRM_DOMAIN?.trim();
  await notifyOwner(db, `💬 ${company?.name ?? `+${phone}`} escreveu (conversa com vocês):\n"${preview.slice(0, 160)}"${domain ? `\nResponder no CRM: https://${domain}/bot/${convId}` : ""}\nWhatsApp: https://wa.me/${phone}`);
}
