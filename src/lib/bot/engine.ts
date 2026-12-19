import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { AiError } from "@/lib/ai/core";
import { runAi } from "@/lib/ai/router";
import { advanceDeal } from "@/lib/crm/deal-flow";
import { generateOutreach } from "@/lib/sdr/run";
import { downloadMedia, instanceToken, sendText, uazConfigured } from "@/lib/bot/uazapi";
import { availableSlots, bookMeeting } from "@/lib/agenda/service";
import { filterByPreference, formatSlot, pickOptions } from "@/lib/agenda/slots";
import {
  botReplySchema, botSystemPrompt, brakeReason, MAX_OBJECTIONS, slotsMessage,
  followupFallback, followupPlan, followupPrompt, followupSchema, brasiliaClock, dailyLimit, inSendWindow, isMobileWhatsApp, isOptOut,
  nextOutboundAt, parseInbound, phoneVariants, splitReply, transcript, typingDelayMs,
} from "@/lib/bot/rules";

type Db = SupabaseClient<Database>;
const OPT_OUT_REPLY = "Tudo certo, não vamos mais enviar mensagens para este número. Obrigado e desculpe o incômodo!";

async function settingsOf(db: Db) {
  const { data } = await db.from("bot_settings").select("*").eq("id", true).single();
  if (!data) throw new Error("Configuração do bot não encontrada.");
  return data;
}

async function ownerName(db: Db, userId: string | null): Promise<string> {
  if (!userId) return "nossa equipe";
  const { data } = await db.from("profiles").select("full_name").eq("id", userId).maybeSingle();
  return data?.full_name?.trim().split(/\s+/)[0] || "nossa equipe";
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
export type InboundResult = { status: "stored" | "ignored" | "duplicate" | "opted_out" | "unauthorized"; conversation_id?: string; message_id?: string; reason?: string };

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

/** Grava a mensagem recebida (sem IA). Valida o token da instância e ignora o que não é conversa. */
export async function handleInbound(db: Db, body: unknown): Promise<InboundResult> {
  const p = parseInbound(body);
  if (!p) return { status: "ignored", reason: "payload sem chat/mensagem" };
  if (!instanceToken() || p.instanceToken !== instanceToken()) return { status: "unauthorized" };
  if (p.kind === "ignore" || !/^\d{10,15}$/.test(p.phone)) return { status: "ignored", reason: "não é mensagem de contato" };
  const s = await settingsOf(db);

  let { data: conv } = await db.from("conversations").select("id, company_id, status, last_inbound_at").in("phone", phoneVariants(p.phone)).limit(1).maybeSingle();
  if (!conv) {
    const link = await resolveCompany(db, p.phone, partnerPhones(s));
    const { data: created } = await db.from("conversations")
      .insert({ phone: p.phone, company_id: link.companyId, summary: link.companyId ? null : `Sem vínculo com empresa (${link.reason}).` })
      .select("id, company_id, status, last_inbound_at").single();
    conv = created;
  }
  if (!conv) return { status: "ignored", reason: "falha ao abrir conversa" };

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

// ---------------------------------------------------------------- resposta
export type ProcessResult = { status: "replied" | "handoff" | "offered" | "booked" | "closed" | "skipped" | "error"; reason?: string; parts?: number };
const CLOSE_AFTER_OBJECTIONS = "Tudo bem, entendo! Obrigado pela atenção. Se em algum momento fizer sentido, é só chamar por aqui. 👋";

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

  // contexto
  const [{ data: history }, { data: company }, { data: audit }, { data: services }, { data: agenda }, { data: meeting }] = await Promise.all([
    db.from("conversation_messages").select("direction, kind, content, sent_by").eq("conversation_id", conv.id).order("created_at", { ascending: false }).limit(20),
    conv.company_id ? db.from("companies").select("id, name, segment, city").eq("id", conv.company_id).maybeSingle() : Promise.resolve({ data: null }),
    conv.company_id ? db.from("audits").select("summary, recommended:services!audits_recommended_service_id_fkey(name)").eq("company_id", conv.company_id).order("version", { ascending: false }).limit(1).maybeSingle() : Promise.resolve({ data: null }),
    db.from("services").select("id, name, description, problems_solved, benefits").eq("active", true).order("name"),
    db.from("agenda_settings").select("meeting_minutes").eq("id", true).maybeSingle(),
    conv.meeting_id ? db.from("meetings").select("starts_at, status, meet_link").eq("id", conv.meeting_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const owner = await ownerName(db, s.enabled_by);
  const minutes = agenda?.meeting_minutes ?? 30;
  const companyText = company
    ? `${company.name}${company.segment ? ` · ${company.segment}` : ""}${company.city ? ` · ${company.city}` : ""}\nAnálise interna: ${audit?.summary ?? "—"}\nServiço recomendado: ${(audit?.recommended as { name?: string } | null)?.name ?? "—"}`
    : "Contato sem cadastro no CRM (não sabemos qual empresa é; pergunte com naturalidade).";
  const catalog = (services ?? []).map((x) => `- ${x.name}: ${(x.description ?? "").slice(0, 200)}${x.problems_solved ? ` Resolve: ${x.problems_solved.slice(0, 160)}` : ""}${x.benefits ? ` Benefícios: ${x.benefits.slice(0, 160)}` : ""}`).join("\n");
  const offeredIso = Array.isArray(conv.offered_slots) ? (conv.offered_slots as string[]) : [];
  const activeMeeting = meeting && meeting.status === "scheduled" && new Date(meeting.starts_at) > new Date() ? meeting : null;
  const objectionsLeft = Math.max(0, MAX_OBJECTIONS - (conv.objection_count ?? 0));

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
        ownerName: owner, catalog, company: companyText, objectionsLeft, meetingMinutes: minutes,
        offered: offeredIso.map((x) => formatSlot(new Date(x))),
        meeting: activeMeeting ? formatSlot(new Date(activeMeeting.starts_at)) : null,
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
  const send = async (text: string) => {
    let n = 0;
    for (const part of splitReply(text)) { await saveOutbound(db, conv.id, part, await sendText(conv.phone, part, typingDelayMs(part)), ai.logId); n++; }
    return n;
  };
  const base = { summary: r.summary || conv.summary, interest: r.interest };

  try {
    // objeções: o limite é garantido pelo código, não só pela IA
    if (r.objection && objectionsLeft === 0 && r.action !== "offer_meeting" && r.action !== "book") {
      const parts = await send(CLOSE_AFTER_OBJECTIONS);
      await db.from("conversations").update({ ...base, interest: "none", status: "closed", offered_slots: null }).eq("id", conv.id);
      return { status: "closed", parts };
    }
    const objectionCount = (conv.objection_count ?? 0) + (r.objection ? 1 : 0);

    if (r.action === "handoff") {
      const parts = await send(r.reply);
      return toHuman(db, conv, company?.name ?? null, s.enabled_by, r.handoff_reason || "Transferido pelo bot",
        `🔔 Assumir conversa — ${name}\nMotivo: ${r.handoff_reason || "pedido do cliente"}\nResumo: ${r.summary}\nInteresse: ${r.interest}\nAbrir: https://wa.me/${conv.phone}`,
        "handoff", parts, { ...base, objection_count: objectionCount });
    }

    if (r.action === "close") {
      const parts = await send(r.reply);
      await db.from("conversations").update({ ...base, objection_count: objectionCount, status: "closed", offered_slots: null }).eq("id", conv.id);
      return { status: "closed", parts };
    }

    if (r.action === "book" && !activeMeeting) {
      const chosen = r.slot_choice >= 1 ? offeredIso[r.slot_choice - 1] : undefined;
      if (chosen) {
        const booked = await bookMeeting(db, {
          start: new Date(chosen), title: `Vexa Flows × ${company?.name ?? "Contato WhatsApp"}`.slice(0, 200),
          notes: `Marcada pelo bot. Resumo: ${r.summary}`.slice(0, 2000),
          companyId: conv.company_id, conversationId: conv.id, phone: conv.phone, source: "bot",
        });
        if (booked.ok) {
          const when = formatSlot(booked.start);
          const parts = await send(`Reunião confirmada: ${when} (${minutes} min) com ${owner}.${booked.meetLink ? `\nLink do Google Meet: ${booked.meetLink}` : ""}\nVou te lembrar 2 horas antes. Até lá!`);
          await db.from("conversations").update({ ...base, interest: "high", objection_count: objectionCount, meeting_id: booked.meetingId, offered_slots: null, offered_at: null }).eq("id", conv.id);
          if (conv.company_id) await advanceDeal(db, conv.company_id, "meeting_scheduled", { create: true, serviceId: null, userId: s.enabled_by });
          await notifyOwner(db, `📅 Reunião marcada pelo bot — ${name}\n${when} (${minutes} min)\n${booked.meetLink ?? ""}\nResumo: ${r.summary}\nWhatsApp: https://wa.me/${conv.phone}`);
          return { status: "booked", parts };
        }
        if (booked.reason === "google") {
          const parts = await send(`Tive um problema para confirmar na agenda agora. ${owner} vai confirmar o horário com você por aqui em instantes.`);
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
  let slots: Date[];
  try { slots = await availableSlots(db); } catch (e) {
    const parts = await send("Vou pedir para a nossa equipe te mandar os horários disponíveis por aqui em instantes.");
    return toHuman(db, conv, companyName, assignee, `Agenda indisponível ao oferecer horários (${e instanceof Error ? e.message : "erro"})`,
      `⚠️ Agenda indisponível — ${name} quer marcar reunião. Verifique a conexão do Google Agenda no CRM. https://wa.me/${conv.phone}`, "handoff", parts, base);
  }
  const now = new Date();
  const preferred = filterByPreference(slots, preference, now);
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
  status: "handoff" | "error", parts = 0, extra: Record<string, unknown> = {},
): Promise<ProcessResult> {
  await db.from("conversations").update({ ...extra, status: "human", handoff_reason: reason.slice(0, 300) }).eq("id", conv.id);
  const summary = typeof extra.summary === "string" && extra.summary ? ` Resumo: ${extra.summary}` : "";
  await handoffTask(db, conv.company_id, companyName ?? conv.phone, `${reason}.${summary}`, assignee);
  await notifyOwner(db, notice);
  return status === "error" ? { status: "error", reason } : { status: "handoff", parts };
}

async function handoffTask(db: Db, companyId: string | null, name: string, description: string, assignee: string | null) {
  const due = new Date(`${brasiliaClock(new Date()).date}T23:59:00-03:00`).toISOString();
  await db.from("tasks").insert({ title: `Assumir conversa no WhatsApp: ${name}`.slice(0, 200), description: description.slice(0, 1000), company_id: companyId, priority: "urgent", due_date: due, assigned_to: assignee });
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
  if (!inSendWindow(now)) return { status: "skipped", reason: "fora da janela (dias úteis 9h–12h e 13h–18h)" };
  if (s.next_outbound_at && new Date(s.next_outbound_at) > now) return { status: "skipped", reason: "aguardando intervalo" };

  const today = brasiliaClock(now).date;
  const dayStart = new Date(`${today}T00:00:00-03:00`).toISOString();
  const [{ count: sentToday }, { data: recent }, { count: optOuts }] = await Promise.all([
    db.from("outreach_messages").select("id", { count: "exact", head: true }).eq("auto_approved", true).eq("status", "sent").gte("sent_at", dayStart),
    db.from("outreach_messages").select("status, rejected_reason").eq("auto_approved", true).in("status", ["sent", "rejected"]).order("updated_at", { ascending: false }).limit(3),
    db.from("conversations").select("id", { count: "exact", head: true }).eq("status", "opted_out").gte("updated_at", dayStart),
  ]);
  const errors = (recent ?? []).filter((m) => m.status === "rejected" && m.rejected_reason?.startsWith("Falha de envio")).length;
  const brake = brakeReason((recent ?? []).length === 3 ? errors : 0, optOuts ?? 0);
  if (brake) {
    await db.from("bot_settings").update({ paused_reason: brake, paused_at: now.toISOString() }).eq("id", true);
    await notifyOwner(db, `⛔ Envios automáticos do bot pausados: ${brake} Reative em Bot WhatsApp no CRM.`);
    return { status: "paused", reason: brake };
  }
  const limit = dailyLimit(s.warmup_started_on, today, s.daily_limit);
  if ((sentToday ?? 0) >= limit) return { status: "skipped", reason: `limite do dia atingido (${limit})` };

  // reserva o horário (evita dois envios simultâneos)
  const claim = db.from("bot_settings").update({ next_outbound_at: nextOutboundAt(now).toISOString() }).eq("id", true);
  const { data: claimed } = await (s.next_outbound_at ? claim.lte("next_outbound_at", now.toISOString()) : claim.is("next_outbound_at", null)).select("id");
  if (!claimed?.length) return { status: "skipped", reason: "outro envio em andamento" };

  // próximo lead: nota ≥ mínimo, celular, sem "não contatar", nunca abordado e sem conversa
  const { data: candidates } = await db.from("companies").select("id, name, phone_normalized, lead_score")
    .is("archived_at", null).eq("do_not_contact", false).gte("lead_score", s.min_score)
    .order("lead_score", { ascending: false }).order("scored_at").limit(50);
  const mobiles = (candidates ?? []).filter((c) => isMobileWhatsApp(c.phone_normalized));
  const ids = mobiles.map((c) => c.id);
  const phones = [...new Set(mobiles.flatMap((c) => phoneVariants(c.phone_normalized!)))];
  const [{ data: sent }, { data: convs }] = ids.length
    ? await Promise.all([
      db.from("outreach_messages").select("company_id").in("company_id", ids).eq("status", "sent"),
      db.from("conversations").select("company_id, phone").in("phone", phones),
    ])
    : [{ data: [] }, { data: [] }];
  const used = new Set((sent ?? []).map((x) => x.company_id));
  const busyPhones = new Set((convs ?? []).map((x) => x.phone));
  const sentPhones = new Set(mobiles.filter((c) => used.has(c.id)).flatMap((c) => phoneVariants(c.phone_normalized!)));
  // nunca o número do dono; nunca um telefone que já tem conversa ou já recebeu abordagem (mesmo em outra empresa)
  const partners = new Set(partnerPhones(s).flatMap(phoneVariants));
  const lead = mobiles.find((c) => {
    const v = phoneVariants(c.phone_normalized!);
    return !used.has(c.id) && !v.some((x) => busyPhones.has(x) || sentPhones.has(x) || partners.has(x));
  });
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

  const { error: apErr } = await db.from("outreach_messages").update({ status: "approved", approved_by: s.enabled_by, auto_approved: true }).eq("id", draft.id);
  if (apErr) return { status: "error", reason: `aprovação automática: ${apErr.message}`, company: lead.name };

  let externalId: string | null = null;
  try {
    externalId = await sendText(lead.phone_normalized!, draft.content, typingDelayMs(draft.content));
  } catch (e) {
    const msg = e instanceof Error ? e.message : "erro";
    await db.from("outreach_messages").update({ status: "rejected", rejected_reason: `Falha de envio: ${msg}`.slice(0, 300) }).eq("id", draft.id);
    return { status: "error", reason: msg, company: lead.name };
  }

  await db.from("outreach_messages").update({ status: "sent", sent_at: new Date().toISOString() }).eq("id", draft.id);
  const { data: conv } = await db.from("conversations").insert({ phone: lead.phone_normalized!, company_id: lead.id }).select("id").single();
  if (conv) await saveOutbound(db, conv.id, draft.content, externalId);
  const dealId = await advanceDeal(db, lead.id, "contacted", { create: true, serviceId: draft.service_id, userId: s.enabled_by });
  await db.from("interactions").insert({ company_id: lead.id, deal_id: dealId, channel: "whatsapp", type: "message", direction: "outbound", content: draft.content });
  if (!s.warmup_started_on) await db.from("bot_settings").update({ warmup_started_on: today }).eq("id", true);
  return { status: "sent", company: lead.name };
}

// ---------------------------------------------------------------- retomada de contato
export type FollowupResult = { status: "sent" | "skipped" | "error"; reason?: string; company?: string; closed?: number };

/**
 * Retoma conversas em que o cliente parou de responder (no máximo uma mensagem por chamada).
 * Regras em `followupPlan`: só dias úteis em horário comercial, 24 h/+72 h para quem conversou, 72 h para quem nunca respondeu,
 * encerra 96 h após a última tentativa. Nunca para "não contatar", conversa com humano, ou com reunião marcada.
 */
export async function followupTick(db: Db, now = new Date()): Promise<FollowupResult> {
  const s = await settingsOf(db);
  if (!s.replies_enabled) return { status: "skipped", reason: "respostas do bot desligadas" };
  if (!uazConfigured()) return { status: "error", reason: "UazAPI não configurada" };
  if (!inSendWindow(now)) return { status: "skipped", reason: "fora da janela (dias úteis 9h–12h e 13h–18h)" };

  const { data: convs } = await db.from("conversations")
    .select("id, phone, status, company_id, meeting_id, last_inbound_at, last_outbound_at, followup_count, offered_slots, offered_at")
    .eq("status", "bot").not("last_outbound_at", "is", null).order("last_outbound_at").limit(100);

  let closed = 0;
  for (const c of convs ?? []) {
    const plan = followupPlan(c, now);
    if (plan.kind === "wait") continue;
    if (plan.kind === "close") {
      await db.from("conversations").update({ status: "closed", offered_slots: null, summary: "Encerrada: cliente não respondeu às retomadas." }).eq("id", c.id).eq("status", "bot");
      closed++;
      continue;
    }
    // reunião marcada e futura: não retomar
    if (c.meeting_id) {
      const { data: m } = await db.from("meetings").select("status, starts_at").eq("id", c.meeting_id).maybeSingle();
      if (m?.status === "scheduled" && new Date(m.starts_at) > now) continue;
    }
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
        system: followupPrompt({ attempt: plan.attempt!, total: plan.total!, engaged: plan.engaged!, ownerName: await ownerName(db, s.enabled_by) }),
        prompt: `Empresa: ${company?.name ?? "não identificada"}\nConversa até agora (mais antiga primeiro):\n${transcript([...(history ?? [])].reverse())}`,
        schema: followupSchema, toolName: "retomar_contato", toolDescription: "Mensagem curta de retomada no WhatsApp.",
        maxTokens: 300, companyId: c.company_id,
      }, db);
      text = ai.data.reply.slice(0, 400);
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
