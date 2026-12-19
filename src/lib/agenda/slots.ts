// Cálculo de horários livres — código convencional, sem IA. Fuso fixo de Brasília (UTC-3, sem horário de verão).

export type AgendaRules = { meeting_minutes: number; buffer_minutes: number; min_notice_hours: number; horizon_days: number };
export type WeeklyRule = { weekday: number; start_time: string; end_time: string };
export type Interval = { start: Date; end: Date };

export const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

const OFFSET_H = 3; // UTC = horário de Brasília + 3h
const MIN = 60_000;
const DAY = 86_400_000;

function hm(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
}

/** Data (ano, mês, dia, dia da semana) no horário de Brasília. */
export function brasiliaDate(d: Date) {
  const l = new Date(d.getTime() - OFFSET_H * 3_600_000);
  return { y: l.getUTCFullYear(), m: l.getUTCMonth(), d: l.getUTCDate(), weekday: l.getUTCDay() };
}

/** Instante UTC correspondente a (dia local, minutos desde 00:00 em Brasília). */
export function atBrasilia(y: number, m: number, d: number, minutes: number): Date {
  return new Date(Date.UTC(y, m, d, OFFSET_H, 0) + minutes * MIN);
}

const overlaps = (a0: number, a1: number, b: Interval) => a0 < b.end.getTime() && b.start.getTime() < a1;

/**
 * Horários de início livres, em ordem. Um horário é livre quando:
 * cabe inteiro numa faixa semanal; respeita a antecedência mínima e o limite de dias;
 * não toca nenhum bloqueio; e fica a pelo menos `buffer_minutes` de qualquer compromisso ocupado
 * (reuniões marcadas e eventos do Google Agenda).
 */
export function freeSlots(input: { now: Date; rules: AgendaRules; weekly: WeeklyRule[]; blocks: Interval[]; busy: Interval[]; limit?: number }): Date[] {
  const { now, rules, weekly, blocks, busy } = input;
  const dur = rules.meeting_minutes * MIN;
  const buf = rules.buffer_minutes * MIN;
  const earliest = now.getTime() + rules.min_notice_hours * 3_600_000;
  const out: Date[] = [];
  for (let day = 0; day <= rules.horizon_days; day++) {
    const { y, m, d, weekday } = brasiliaDate(new Date(now.getTime() + day * DAY));
    const ranges = weekly.filter((r) => r.weekday === weekday).sort((a, b) => hm(a.start_time) - hm(b.start_time));
    for (const r of ranges) {
      const end = atBrasilia(y, m, d, hm(r.end_time)).getTime();
      for (let t = atBrasilia(y, m, d, hm(r.start_time)).getTime(); t + dur <= end; t += dur) {
        if (t < earliest) continue;
        if (blocks.some((b) => overlaps(t, t + dur, b))) continue;
        if (busy.some((b) => overlaps(t - buf, t + dur + buf, b))) continue;
        out.push(new Date(t));
        if (input.limit && out.length >= input.limit) return out;
      }
    }
  }
  return out;
}

/** Até `n` opções variadas para oferecer ao cliente: a primeira livre e depois dias (ou turnos) diferentes. */
export function pickOptions(slots: Date[], n = 3): Date[] {
  const key = (s: Date) => { const b = brasiliaDate(s); return `${b.y}-${b.m}-${b.d}`; };
  const turno = (s: Date) => (s.getUTCHours() - OFFSET_H < 12 ? "manhã" : "tarde");
  const chosen: Date[] = [];
  for (const s of slots) { if (chosen.length >= n) break; if (!chosen.some((c) => key(c) === key(s))) chosen.push(s); }
  for (const s of slots) { if (chosen.length >= n) break; if (!chosen.some((c) => key(c) === key(s) && turno(c) === turno(s))) chosen.push(s); }
  for (const s of slots) { if (chosen.length >= n) break; if (!chosen.includes(s)) chosen.push(s); }
  return chosen.sort((a, b) => a.getTime() - b.getTime());
}

const fmt = new Intl.DateTimeFormat("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
/** Ex.: "seg., 21/12 às 10:00" */
export function formatSlot(d: Date): string {
  const p = Object.fromEntries(fmt.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.weekday} ${p.day}/${p.month} às ${p.hour}:${p.minute}`;
}

/** O horário pedido continua livre? (revalidação antes de marcar) */
export function isStillFree(start: Date, input: Omit<Parameters<typeof freeSlots>[0], "limit">): boolean {
  return freeSlots(input).some((s) => s.getTime() === start.getTime());
}
