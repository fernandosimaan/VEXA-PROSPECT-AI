// Cálculo de horários livres — código convencional, sem IA. Fuso fixo de Brasília (UTC-3, sem horário de verão).
import { easterSunday, isNoSendDay } from "@/lib/calendar/holidays";

export type AgendaRules = { meeting_minutes: number; buffer_minutes: number; min_notice_hours: number; horizon_days: number };
export type WeeklyRule = { weekday: number; start_time: string; end_time: string };
export type Interval = { start: Date; end: Date };
/** Faixa de uma data específica (substitui as faixas semanais daquele dia). `day` = "AAAA-MM-DD". */
export type DateRule = { day: string; start_time: string; end_time: string };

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
 * não toca nenhum bloqueio; fica a pelo menos `buffer_minutes` de qualquer compromisso ocupado
 * (reuniões marcadas e eventos do Google Agenda); e não cai em feriado — a não ser que a data
 * tenha horários próprios cadastrados na Agenda (aí vale o que foi cadastrado).
 */
export function freeSlots(input: { now: Date; rules: AgendaRules; weekly: WeeklyRule[]; dateRules?: DateRule[]; blocks: Interval[]; busy: Interval[]; limit?: number }): Date[] {
  const { now, rules, weekly, blocks, busy } = input;
  const special = input.dateRules ?? [];
  const dur = rules.meeting_minutes * MIN;
  const buf = rules.buffer_minutes * MIN;
  const earliest = now.getTime() + rules.min_notice_hours * 3_600_000;
  const out: Date[] = [];
  for (let day = 0; day <= rules.horizon_days; day++) {
    const { y, m, d, weekday } = brasiliaDate(new Date(now.getTime() + day * DAY));
    const key = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const forDay = special.filter((r) => r.day === key);
    if (!forDay.length && isNoSendDay(key)) continue; // feriado/véspera sem horário aberto de propósito
    const ranges = (forDay.length ? forDay : weekly.filter((r) => r.weekday === weekday)).sort((a, b) => hm(a.start_time) - hm(b.start_time));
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

// ---------------------------------------------------------------- faixas digitadas
export type Range = { start_time: string; end_time: string };
const toHHMM = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/**
 * Lê faixas digitadas livremente: "8-12, 15-19", "08:00–12:00; 15h às 19h30", "8h30-12".
 * Vazio = sem atendimento. Devolve erro legível se algo estiver inválido ou sobreposto.
 */
export function parseRanges(text: string): { ok: true; ranges: Range[] } | { ok: false; error: string } {
  const t = text.trim();
  if (!t || /^(-|—|fechado|folga|nenhum)$/i.test(t)) return { ok: true, ranges: [] };
  const parts = t.split(/[,;\n]+|\s+e\s+/i).map((p) => p.trim()).filter(Boolean);
  const out: { s: number; e: number }[] = [];
  for (const p of parts) {
    const m = p.match(/^(\d{1,2})(?:[:h](\d{2})?)?h?\s*(?:-|–|—|a|às|as|até)\s*(\d{1,2})(?:[:h](\d{2})?)?h?$/i);
    if (!m) return { ok: false, error: `Não entendi "${p}". Use algo como 8-12, 15-19.` };
    const s = Number(m[1]) * 60 + Number(m[2] ?? 0);
    const e = Number(m[3]) * 60 + Number(m[4] ?? 0);
    if (Number(m[1]) > 23 || Number(m[3]) > 24 || Number(m[2] ?? 0) > 59 || Number(m[4] ?? 0) > 59 || e > 24 * 60) return { ok: false, error: `Horário inválido em "${p}".` };
    if (e <= s) return { ok: false, error: `Em "${p}" o fim precisa ser depois do início.` };
    out.push({ s, e: Math.min(e, 23 * 60 + 59) });
  }
  out.sort((a, b) => a.s - b.s);
  for (let i = 1; i < out.length; i++) if (out[i].s < out[i - 1].e) return { ok: false, error: "Há faixas que se sobrepõem." };
  return { ok: true, ranges: out.map((r) => ({ start_time: toHHMM(r.s), end_time: toHHMM(r.e) })) };
}

/** "08:00–12:00, 15:00–19:00" */
export function formatRanges(rs: { start_time: string; end_time: string }[]): string {
  return [...rs].sort((a, b) => a.start_time.localeCompare(b.start_time)).map((r) => `${r.start_time.slice(0, 5)}–${r.end_time.slice(0, 5)}`).join(", ");
}

// ---------------------------------------------------------------- preferência do cliente
const WD_WORDS: [RegExp, number][] = [
  [/\bdomingo/, 0], [/\bsegunda/, 1], [/\bter[cç]a/, 2], [/\bquarta/, 3], [/\bquinta/, 4], [/\bsexta/, 5], [/\bs[aá]bado/, 6],
];

/**
 * Filtra horários pelo que o cliente pediu em texto livre ("quinta à tarde", "amanhã cedo", "depois das 16h", "dia 23").
 * Sem preferência reconhecível, devolve a lista inteira.
 */
export function filterByPreference(slots: Date[], pref: string | null | undefined, now: Date): Date[] {
  const p = (pref ?? "").toLowerCase().normalize("NFC").trim();
  if (!p) return slots;
  const local = (d: Date) => { const b = brasiliaDate(d); const mins = Math.round((d.getTime() - atBrasilia(b.y, b.m, b.d, 0).getTime()) / MIN); return { ...b, mins }; };
  const today = brasiliaDate(now);
  const tomorrow = brasiliaDate(new Date(now.getTime() + DAY));
  const tests: ((d: ReturnType<typeof local>) => boolean)[] = [];
  const days = WD_WORDS.filter(([re]) => re.test(p)).map(([, n]) => n);
  if (days.length) tests.push((d) => days.includes(d.weekday));
  if (/\bhoje\b/.test(p)) tests.push((d) => d.y === today.y && d.m === today.m && d.d === today.d);
  if (/\bamanh[aã](?![a-z])/.test(p)) tests.push((d) => d.y === tomorrow.y && d.m === tomorrow.m && d.d === tomorrow.d);
  const dm = p.match(/\b(?:dia\s+)?(\d{1,2})(?:\/(\d{1,2}))?\b(?!\s*h|:)/);
  if (dm && (dm[2] || /\bdia\s+\d/.test(p))) tests.push((d) => d.d === Number(dm[1]) && (!dm[2] || d.m + 1 === Number(dm[2])));
  if (/manh[aã]|\bcedo\b/.test(p)) tests.push((d) => d.mins < 12 * 60);
  if (/tarde/.test(p)) tests.push((d) => d.mins >= 12 * 60 && d.mins < 18 * 60);
  if (/noite/.test(p)) tests.push((d) => d.mins >= 18 * 60);
  const after = p.match(/(?:depois d[ao]s?|a partir d[ao]s?|ap[oó]s (?:as)?)\s*(\d{1,2})(?:[:h](\d{2}))?/);
  if (after) tests.push((d) => d.mins >= Number(after[1]) * 60 + Number(after[2] ?? 0));
  const before = p.match(/(?:antes d[ao]s?|at[eé] [àa]s?)\s*(\d{1,2})(?:[:h](\d{2}))?/);
  if (before) tests.push((d) => d.mins + 0 < Number(before[1]) * 60 + Number(before[2] ?? 0));
  const at = !after && !before && p.match(/\b[àa]s\s*(\d{1,2})(?:[:h](\d{2}))?|\b(\d{1,2})h(\d{2})?\b/);
  if (at) { const h = Number(at[1] ?? at[3]); const mi = Number(at[2] ?? at[4] ?? 0); tests.push((d) => d.mins === h * 60 + mi); }
  if (!tests.length) return slots;
  return slots.filter((s) => { const d = local(s); return tests.every((t) => t(d)); });
}

// ---------------------------------------------------------------- "a partir de quando" o cliente quer
const MONTH_WORDS: [RegExp, number][] = [
  [/\bjan(?:eiro)?\b/, 0], [/\bfev(?:ereiro)?\b/, 1], [/\bmarco\b/, 2], [/\babril\b/, 3], [/\bmaio\b/, 4], [/\bjunho\b/, 5],
  [/\bjulho\b/, 6], [/\bagosto\b/, 7], [/\bsetembro\b/, 8], [/\boutubro\b/, 9], [/\bnovembro\b/, 10], [/\bdezembro\b/, 11],
];
const NUM_WORDS: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, quinze: 15, trinta: 30 };
const fold = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
const monthIn = (t: string) => MONTH_WORDS.find(([re]) => re.test(t))?.[1];

/**
 * Dia a partir do qual o cliente quer conversar, lido do texto livre: "ano que vem", "janeiro", "meados de fevereiro",
 * "15 de janeiro", "12/01", "depois das festas", "depois do carnaval", "semana que vem", "mês que vem",
 * "daqui a 2 semanas", "dia 23". Devolve 00:00 (Brasília) desse dia, ou null se não reconhecer ou se for hoje/passado.
 * Dia da semana, "amanhã", turnos e horas ficam com `filterByPreference`.
 */
export function preferenceStart(pref: string | null | undefined, now: Date): Date | null {
  const p = fold(pref ?? "");
  if (!p) return null;
  const t = brasiliaDate(now);
  const today = Date.UTC(t.y, t.m, t.d);
  const ahead = (y: number, m: number, d: number) => { // mesma data no ano seguinte se já passou
    const v = Date.UTC(y, m, d);
    return v < today ? Date.UTC(y + 1, m, d) : v;
  };
  let target: number | null = null;

  const numeric = p.match(/\b(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*\/\s*(\d{2,4}))?\b/);
  const written = p.match(/\b(\d{1,2})\s+de\s+([a-z]+)(?:\s+de\s+(\d{4}))?/);
  const writtenMonth = written ? monthIn(written[2]) : undefined;
  const year = (raw?: string) => (raw ? (raw.length === 2 ? 2000 + Number(raw) : Number(raw)) : null);
  if (numeric && Number(numeric[2]) >= 1 && Number(numeric[2]) <= 12) {
    const [d, m, y] = [Number(numeric[1]), Number(numeric[2]) - 1, year(numeric[3])];
    target = y ? Date.UTC(y, m, d) : ahead(t.y, m, d);
  } else if (written && writtenMonth !== undefined) {
    const y = year(written[3]);
    target = y ? Date.UTC(y, writtenMonth, Number(written[1])) : ahead(t.y, writtenMonth, Number(written[1]));
  } else if (/\b(ano que vem|proximo ano|ano seguinte)\b/.test(p)) {
    target = Date.UTC(t.y + 1, 0, 1);
  } else if (/\b(depois|apos|passar|passando|pos)\b.*\bnatal\b/.test(p) && !/ano novo|festas|reveillon|virada/.test(p)) {
    target = ahead(t.y, 11, 26);
  } else if (/\b(depois|apos|passar|passando|pos)\b.*\b(festas|fim de ano|final de ano|ano novo|reveillon|virada)\b|\b(inicio|comeco) do ano\b/.test(p)) {
    target = t.m === 0 ? null : Date.UTC(t.y + 1, 0, 1);
  } else if (/\bcarnaval\b/.test(p) && /\b(depois|apos|passar|passando|pos)\b/.test(p)) {
    const after = (y: number) => easterSunday(y).getTime() - 45 * DAY; // quinta depois da Quarta de Cinzas
    target = after(t.y) > today ? after(t.y) : after(t.y + 1);
  } else if (/\b(semana que vem|proxima semana)\b/.test(p)) {
    target = today + (((8 - t.weekday) % 7) || 7) * DAY; // próxima segunda
  } else if (/\b(mes que vem|proximo mes)\b/.test(p)) {
    target = Date.UTC(t.y, t.m + 1, 1);
  } else if (/\bdaqui a\b/.test(p)) {
    const m = p.match(/\bdaqui a (\d{1,2}|[a-z]+) (dias?|semanas?|mes|meses)\b/);
    const n = m ? (/^\d+$/.test(m[1]) ? Number(m[1]) : NUM_WORDS[m[1]]) : undefined;
    if (m && n) target = m[2].startsWith("dia") ? today + n * DAY : m[2].startsWith("semana") ? today + n * 7 * DAY : Date.UTC(t.y, t.m + n, t.d);
  } else if (monthIn(p) !== undefined) {
    const m = monthIn(p)!;
    const day = /\b(meados|meio|metade)\b/.test(p) ? 15 : /\b(fim|final|ultima semana|ultimos dias)\b/.test(p) ? 22 : 1;
    if (m === t.m && day <= t.d) target = null;
    else target = m > t.m || (m === t.m && day > t.d) ? Date.UTC(t.y, m, day) : Date.UTC(t.y + 1, m, day);
  } else {
    const dia = p.match(/\bdia (\d{1,2})\b/);
    if (dia && Number(dia[1]) >= 1 && Number(dia[1]) <= 31) {
      const d = Number(dia[1]);
      target = d > t.d ? Date.UTC(t.y, t.m, d) : Date.UTC(t.y, t.m + 1, d);
    }
  }

  if (target === null || target <= today || target > today + 400 * DAY) return null;
  const v = new Date(target);
  return atBrasilia(v.getUTCFullYear(), v.getUTCMonth(), v.getUTCDate(), 0);
}

/** Primeiro dia útil (seg–sex, sem feriado/véspera) a partir de `from`, no horário `minutes` (Brasília), nunca antes de `from`. */
export function nextBusinessMoment(from: Date, minutes = 9 * 60 + 30): Date {
  for (let i = 0; i < 60; i++) {
    const { y, m, d, weekday } = brasiliaDate(new Date(from.getTime() + i * DAY));
    const key = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    if (weekday < 1 || weekday > 5 || isNoSendDay(key)) continue;
    const at = atBrasilia(y, m, d, minutes);
    if (at.getTime() >= from.getTime()) return at;
  }
  return from;
}

