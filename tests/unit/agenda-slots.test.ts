import { describe, expect, it } from "vitest";
import { atBrasilia, formatSlot, freeSlots, isStillFree, nextBusinessMoment, pickOptions, preferenceStart, type WeeklyRule } from "@/lib/agenda/slots";

const rules = { meeting_minutes: 30, buffer_minutes: 15, min_notice_hours: 3, horizon_days: 14 };
const weekly: WeeklyRule[] = [1, 2, 3, 4, 5].flatMap((d) => [
  { weekday: d, start_time: "09:00:00", end_time: "12:00:00" },
  { weekday: d, start_time: "14:00:00", end_time: "18:00:00" },
]);
const bsb = (s: string) => new Date(`${s}-03:00`);
const iso = (d: Date) => formatSlot(d);
const base = { rules, weekly, blocks: [], busy: [] };

describe("horários livres", () => {
  it("segunda 08h: primeiro horário respeita 3h de antecedência (11h) e o fim da faixa (11h30 é o último da manhã)", () => {
    const s = freeSlots({ ...base, now: bsb("2026-12-21T08:00:00") });
    expect(s.slice(0, 4).map(iso)).toEqual(["seg. 21/12 às 11:00", "seg. 21/12 às 11:30", "seg. 21/12 às 14:00", "seg. 21/12 às 14:30"]);
  });
  it("não oferece sábado e domingo", () => {
    const s = freeSlots({ ...base, now: bsb("2026-12-19T08:00:00"), limit: 1 });
    expect(iso(s[0])).toBe("seg. 21/12 às 09:00");
  });
  it("respeita o intervalo de 15 min em volta de compromissos (reunião 10:00–10:30 bloqueia 09:30 e 10:30)", () => {
    const busy = [{ start: bsb("2026-12-22T10:00:00"), end: bsb("2026-12-22T10:30:00") }];
    const s = freeSlots({ ...base, busy, now: bsb("2026-12-21T19:00:00") }).filter((d) => iso(d).includes("22/12")).slice(0, 4).map(iso);
    expect(s).toEqual(["ter. 22/12 às 09:00", "ter. 22/12 às 11:00", "ter. 22/12 às 11:30", "ter. 22/12 às 14:00"]);
  });
  it("bloqueio de dia inteiro (feriado) remove o dia", () => {
    const blocks = [{ start: bsb("2026-12-24T00:00:00"), end: bsb("2026-12-26T00:00:00") }];
    const s = freeSlots({ ...base, blocks, now: bsb("2026-12-23T19:00:00"), limit: 1 });
    expect(iso(s[0])).toBe("seg. 28/12 às 09:00");
  });
  it("respeita o limite de dias à frente e a duração (60 min não cabe em faixa de 45)", () => {
    expect(freeSlots({ ...base, rules: { ...rules, horizon_days: 1 }, now: bsb("2026-12-19T08:00:00") })).toEqual([]);
    const curta = [{ weekday: 1, start_time: "09:00", end_time: "09:45" }];
    expect(freeSlots({ ...base, weekly: curta, rules: { ...rules, meeting_minutes: 60 }, now: bsb("2026-12-20T08:00:00") })).toEqual([]);
  });
  it("fuso: 09:00 de Brasília é 12:00 UTC", () => {
    expect(atBrasilia(2026, 11, 21, 9 * 60).toISOString()).toBe("2026-12-21T12:00:00.000Z");
    expect(freeSlots({ ...base, now: bsb("2026-12-20T08:00:00"), limit: 1 })[0].toISOString()).toBe("2026-12-21T12:00:00.000Z");
  });
  it("revalidação: horário ocupado entre a oferta e a escolha deixa de ser livre", () => {
    const now = bsb("2026-12-21T08:00:00");
    const alvo = bsb("2026-12-21T14:00:00");
    expect(isStillFree(alvo, { ...base, now })).toBe(true);
    expect(isStillFree(alvo, { ...base, now, busy: [{ start: alvo, end: bsb("2026-12-21T14:30:00") }] })).toBe(false);
    expect(isStillFree(bsb("2026-12-21T14:10:00"), { ...base, now })).toBe(false); // fora da grade
  });
});

describe("opções para o cliente", () => {
  it("3 opções em dias diferentes quando possível", () => {
    const s = freeSlots({ ...base, now: bsb("2026-12-21T08:00:00") });
    expect(pickOptions(s).map(iso)).toEqual(["seg. 21/12 às 11:00", "ter. 22/12 às 09:00", "qua. 23/12 às 09:00"]);
  });
  it("com um único dia, varia o turno", () => {
    const s = freeSlots({ ...base, rules: { ...rules, horizon_days: 0 }, now: bsb("2026-12-21T07:00:00") });
    expect(pickOptions(s).map(iso)).toEqual(["seg. 21/12 às 10:00", "seg. 21/12 às 10:30", "seg. 21/12 às 14:00"]);
  });
  it("lista vazia devolve vazio", () => expect(pickOptions([])).toEqual([]));
});

describe("faixas flexíveis", () => {
  it("entende vários jeitos de digitar e ordena", async () => {
    const { parseRanges } = await import("@/lib/agenda/slots");
    expect(parseRanges("15-19, 8-12")).toEqual({ ok: true, ranges: [{ start_time: "08:00", end_time: "12:00" }, { start_time: "15:00", end_time: "19:00" }] });
    expect(parseRanges("08:00–12:00; 15h às 19h30")).toEqual({ ok: true, ranges: [{ start_time: "08:00", end_time: "12:00" }, { start_time: "15:00", end_time: "19:30" }] });
    expect(parseRanges("8h30-10 e 13-14")).toEqual({ ok: true, ranges: [{ start_time: "08:30", end_time: "10:00" }, { start_time: "13:00", end_time: "14:00" }] });
    expect(parseRanges("")).toEqual({ ok: true, ranges: [] });
    expect(parseRanges("fechado")).toEqual({ ok: true, ranges: [] });
  });
  it("recusa faixas inválidas ou sobrepostas", async () => {
    const { parseRanges } = await import("@/lib/agenda/slots");
    expect(parseRanges("12-8").ok).toBe(false);
    expect(parseRanges("8-12, 11-14").ok).toBe(false);
    expect(parseRanges("25-26").ok).toBe(false);
    expect(parseRanges("manhã").ok).toBe(false);
  });
  it("8–12 e 15–19: oferece 11:30 e pula direto para 15:00", () => {
    const w: WeeklyRule[] = [{ weekday: 1, start_time: "08:00", end_time: "12:00" }, { weekday: 1, start_time: "15:00", end_time: "19:00" }];
    const s = freeSlots({ ...base, weekly: w, rules: { ...rules, min_notice_hours: 0 }, now: bsb("2026-12-21T11:00:00") }).slice(0, 3).map(iso);
    expect(s).toEqual(["seg. 21/12 às 11:00", "seg. 21/12 às 11:30", "seg. 21/12 às 15:00"]);
  });
  it("horário especial numa data substitui o semanal só naquele dia (inclusive sábado)", () => {
    const dateRules = [{ day: "2026-12-22", start_time: "19:00", end_time: "20:00" }, { day: "2026-12-26", start_time: "10:00", end_time: "11:00" }];
    const s = freeSlots({ ...base, dateRules, now: bsb("2026-12-21T19:00:00") }).map(iso);
    expect(s.filter((x) => x.includes("22/12"))).toEqual(["ter. 22/12 às 19:00", "ter. 22/12 às 19:30"]);
    expect(s.filter((x) => x.includes("26/12"))).toEqual(["sáb. 26/12 às 10:00", "sáb. 26/12 às 10:30"]);
    expect(s.some((x) => x.includes("23/12 às 09:00"))).toBe(true); // outros dias seguem o semanal
  });
  it("bloqueio de algumas horas tira só aquele trecho", () => {
    const blocks = [{ start: bsb("2026-12-22T09:00:00"), end: bsb("2026-12-22T10:00:00") }];
    const s = freeSlots({ ...base, blocks, now: bsb("2026-12-21T19:00:00") }).filter((x) => iso(x).includes("22/12")).slice(0, 2).map(iso);
    expect(s).toEqual(["ter. 22/12 às 10:00", "ter. 22/12 às 10:30"]);
  });
});

describe("preferência do cliente", () => {
  const now = bsb("2026-12-21T08:00:00"); // segunda
  const all = () => freeSlots({ ...base, now });
  it("dia da semana e turno", async () => {
    const { filterByPreference } = await import("@/lib/agenda/slots");
    const r = filterByPreference(all(), "terça à tarde", now).map(iso);
    expect(r[0]).toBe("ter. 22/12 às 14:00");
    expect(r.every((x) => x.startsWith("ter.") && Number(x.slice(-5, -3)) >= 14)).toBe(true);
  });
  it("quintas desta quinzena são vésperas (24 e 31/12): nenhuma quinta no período", async () => {
    const { filterByPreference } = await import("@/lib/agenda/slots");
    expect(filterByPreference(all(), "quinta à tarde", now)).toEqual([]);
  });
  it("amanhã cedo, depois das 16h, às 10h, dia 23", async () => {
    const { filterByPreference } = await import("@/lib/agenda/slots");
    expect(filterByPreference(all(), "amanhã cedo", now).map(iso)[0]).toBe("ter. 22/12 às 09:00");
    expect(filterByPreference(all(), "pode ser depois das 16h?", now).map(iso).slice(0, 2)).toEqual(["seg. 21/12 às 16:00", "seg. 21/12 às 16:30"]);
    expect(filterByPreference(all(), "às 10h", now).map(iso)[0]).toBe("ter. 22/12 às 10:00");
    expect(filterByPreference(all(), "dia 23", now).map(iso)[0]).toBe("qua. 23/12 às 09:00");
  });
  it("noite sem horário livre devolve vazio; sem preferência devolve tudo", async () => {
    const { filterByPreference } = await import("@/lib/agenda/slots");
    expect(filterByPreference(all(), "só à noite", now)).toEqual([]);
    expect(filterByPreference(all(), "", now)).toHaveLength(all().length);
    expect(filterByPreference(all(), "qualquer um", now)).toHaveLength(all().length);
  });
});

describe("feriados na agenda", () => {
  it("não oferece véspera de Natal, Natal, véspera de Ano-Novo nem 1º/1", () => {
    const days = new Set(freeSlots({ ...base, now: bsb("2026-12-21T08:00:00") }).map((d) => iso(d).slice(5, 10)));
    for (const d of ["24/12", "25/12", "31/12", "01/01"]) expect(days.has(d)).toBe(false);
    for (const d of ["22/12", "23/12", "28/12", "29/12", "30/12", "04/01"]) expect(days.has(d)).toBe(true);
  });
  it("data aberta de propósito na Agenda vale mesmo sendo véspera", () => {
    const s = freeSlots({ ...base, now: bsb("2026-12-23T19:00:00"), dateRules: [{ day: "2026-12-24", start_time: "09:00", end_time: "10:00" }], limit: 2 });
    expect(s.map(iso)).toEqual(["qui. 24/12 às 09:00", "qui. 24/12 às 09:30"]);
  });
});

describe("a partir de quando o cliente quer (texto livre)", () => {
  const now = bsb("2026-12-21T10:00:00"); // segunda
  const day = (t: string) => { const d = preferenceStart(t, now); return d ? iso(d).slice(5, 10) : null; };
  it.each([
    ["só ano que vem", "01/01"], ["janeiro", "01/01"], ["início de janeiro", "01/01"], ["meados de janeiro", "15/01"],
    ["fim de janeiro", "22/01"], ["15 de janeiro", "15/01"], ["dia 12/01", "12/01"], ["12/1/2027", "12/01"],
    ["depois das festas", "01/01"], ["depois do Natal", "26/12"], ["depois do carnaval", "11/02"], ["semana que vem", "28/12"],
    ["mês que vem", "01/01"], ["daqui a 2 semanas", "04/01"], ["daqui a duas semanas", "04/01"], ["dia 23", "23/12"],
    ["dia 5", "05/01"], ["março", "01/03"], ["fim de dezembro", "22/12"],
  ])("%s → %s", (t, d) => expect(day(t)).toBe(d));
  it.each(["", "quinta à tarde", "amanhã cedo", "depois das 16h", "dezembro", "às 10h", "qualquer dia"])("'%s' → sem data (fica com o filtro)", (t) =>
    expect(preferenceStart(t, now)).toBeNull());
  it("ano certo: janeiro pedido em dezembro é do ano seguinte", () => {
    expect(preferenceStart("janeiro", now)!.toISOString()).toBe("2027-01-01T03:00:00.000Z");
  });
});

describe("próximo dia útil", () => {
  it("pula feriado e fim de semana: 1º/1/2027 (sexta) → segunda 04/01 às 09:30", () => {
    expect(iso(nextBusinessMoment(bsb("2027-01-01T00:00:00")))).toBe("seg. 04/01 às 09:30");
  });
  it("pula vésperas e Natal: 24/12 → segunda 28/12", () => {
    expect(iso(nextBusinessMoment(bsb("2026-12-24T00:00:00")))).toBe("seg. 28/12 às 09:30");
  });
  it("nunca antes do momento pedido: segunda 10h → terça 09:30", () => {
    expect(iso(nextBusinessMoment(bsb("2026-12-21T10:00:00")))).toBe("ter. 22/12 às 09:30");
  });
});
