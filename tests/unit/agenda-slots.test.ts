import { describe, expect, it } from "vitest";
import { atBrasilia, formatSlot, freeSlots, isStillFree, pickOptions, type WeeklyRule } from "@/lib/agenda/slots";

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
