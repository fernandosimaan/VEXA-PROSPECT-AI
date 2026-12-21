import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { createMeetEvent, deleteEvent, googleBusy, GoogleError } from "@/lib/agenda/google";
import { freeSlots, isStillFree, type AgendaRules, type DateRule, type Interval, type WeeklyRule } from "@/lib/agenda/slots";

type Db = SupabaseClient<Database>;
const DAY = 86_400_000;

/** Regras + compromissos ocupados (reuniões marcadas e Google Agenda) para o período da agenda. */
/**
 * Regras, faixas, bloqueios e compromissos ocupados para calcular horários.
 * `coverUntil` amplia o período analisado (ex.: conferir um horário de janeiro marcado em dezembro, além do limite de dias).
 */
export async function agendaContext(db: Db, now = new Date(), coverUntil?: Date) {
  const today = new Date(now.getTime() - 3 * 3_600_000).toISOString().slice(0, 10);
  const [{ data: rules }, { data: weekly }, { data: dateRules }, { data: blocks }, { data: meetings }] = await Promise.all([
    db.from("agenda_settings").select("meeting_minutes, buffer_minutes, min_notice_hours, horizon_days").eq("id", true).single(),
    db.from("agenda_availability").select("weekday, start_time, end_time"),
    db.from("agenda_date_hours").select("day, start_time, end_time").gte("day", today),
    db.from("agenda_blocks").select("starts_at, ends_at").gte("ends_at", now.toISOString()),
    db.from("meetings").select("starts_at, ends_at, google_event_id").eq("status", "scheduled").gte("ends_at", now.toISOString()),
  ]);
  if (!rules) throw new Error("Configuração da agenda ausente.");
  const extra = coverUntil ? Math.ceil((coverUntil.getTime() - now.getTime()) / DAY) : 0;
  const horizon = Math.min(400, Math.max(rules.horizon_days, extra));
  const until = new Date(now.getTime() + (horizon + 1) * DAY);
  // eventos que já são reuniões nossas aparecem também no Google; duplicar não muda o resultado
  const google = await googleBusy(now, until);
  const busy: Interval[] = [
    ...(meetings ?? []).map((m) => ({ start: new Date(m.starts_at), end: new Date(m.ends_at) })),
    ...google,
  ];
  return {
    now, rules: { ...(rules as AgendaRules), horizon_days: horizon }, weekly: (weekly ?? []) as WeeklyRule[], dateRules: (dateRules ?? []) as DateRule[],
    blocks: (blocks ?? []).map((b) => ({ start: new Date(b.starts_at), end: new Date(b.ends_at) })), busy,
  };
}

/**
 * Horários livres. Com `from` (ex.: cliente pediu "janeiro"), a busca começa nesse dia e vai pelo mesmo número de dias
 * do limite da agenda; a antecedência mínima continua contando a partir de agora.
 */
export async function availableSlots(db: Db, opts: { now?: Date; limit?: number; from?: Date | null } = {}): Promise<Date[]> {
  const now = opts.now ?? new Date();
  if (!opts.from || opts.from.getTime() <= now.getTime()) {
    const ctx = await agendaContext(db, now);
    return freeSlots({ ...ctx, limit: opts.limit });
  }
  const ctx = await agendaContext(db, opts.from);
  return freeSlots({ ...ctx, limit: opts.limit });
}

export type BookInput = {
  start: Date; title: string; notes?: string | null;
  companyId?: string | null; conversationId?: string | null; contactName?: string | null; phone?: string | null;
  source: "user" | "bot"; userId?: string | null;
};
export type BookResult =
  | { ok: true; meetingId: string; meetLink: string | null; start: Date; end: Date }
  | { ok: false; reason: "taken" | "google"; message: string };

/**
 * Marca a reunião: revalida o horário, cria o evento com Meet no Google e grava.
 * Se a gravação falhar (outro cliente pegou o horário no mesmo instante), apaga o evento criado.
 */
export async function bookMeeting(db: Db, i: BookInput): Promise<BookResult> {
  let ctx;
  // o período analisado sempre cobre o horário escolhido (pode estar além do limite de dias da agenda)
  try { ctx = await agendaContext(db, new Date(), new Date(i.start.getTime() + 86_400_000)); } catch (e) {
    return { ok: false, reason: "google", message: e instanceof GoogleError ? e.message : "Não foi possível consultar a agenda." };
  }
  if (!isStillFree(i.start, ctx)) return { ok: false, reason: "taken", message: "Esse horário não está mais disponível." };
  const end = new Date(i.start.getTime() + ctx.rules.meeting_minutes * 60_000);

  let ev;
  try {
    ev = await createMeetEvent({
      requestId: randomUUID(), title: i.title, start: i.start, end,
      description: [i.notes, i.phone ? `WhatsApp: https://wa.me/${i.phone}` : null, "Agendado pelo Vexa Prospect AI."].filter(Boolean).join("\n"),
    });
  } catch (e) {
    return { ok: false, reason: "google", message: e instanceof GoogleError ? e.message : "Falha ao criar o evento no Google Agenda." };
  }

  const { data, error } = await db.from("meetings").insert({
    title: i.title, notes: i.notes ?? null, starts_at: i.start.toISOString(), ends_at: end.toISOString(),
    company_id: i.companyId ?? null, conversation_id: i.conversationId ?? null, contact_name: i.contactName ?? null, phone: i.phone ?? null,
    source: i.source, created_by: i.userId ?? null, google_event_id: ev.eventId, meet_link: ev.meetLink,
  }).select("id").single();
  if (error || !data) {
    try { await deleteEvent(ev.eventId); } catch { /* melhor esforço */ }
    return error?.code === "23P01"
      ? { ok: false, reason: "taken", message: "Esse horário acabou de ser ocupado." }
      : { ok: false, reason: "google", message: "Não foi possível gravar a reunião." };
  }
  return { ok: true, meetingId: data.id, meetLink: ev.meetLink, start: i.start, end };
}

/** Cancela no CRM e remove do Google Agenda. */
export async function cancelMeeting(db: Db, id: string): Promise<{ ok: boolean; message: string }> {
  const { data: m } = await db.from("meetings").select("id, status, google_event_id").eq("id", id).maybeSingle();
  if (!m) return { ok: false, message: "Reunião não encontrada." };
  if (m.status !== "scheduled") return { ok: false, message: "Essa reunião não está mais marcada." };
  if (m.google_event_id) {
    try { await deleteEvent(m.google_event_id); } catch (e) {
      return { ok: false, message: e instanceof GoogleError ? e.message : "Não foi possível remover do Google Agenda." };
    }
  }
  await db.from("meetings").update({ status: "cancelled", cancelled_at: new Date().toISOString() }).eq("id", id);
  return { ok: true, message: "Reunião cancelada e removida do Google Agenda." };
}
