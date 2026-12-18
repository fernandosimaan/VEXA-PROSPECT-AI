import { describe, expect, it } from "vitest";
import { dateInBrasilia, funnelRows, isSuggestionKey, parsePeriod, pct, taskFromSuggestion, type Suggestion } from "@/lib/reports/rules";

const id = "6f1c2a7e-3b4d-4e5f-8a9b-0c1d2e3f4a5b";
const s: Suggestion = { key: `no_reply:${id}`, kind: "no_reply", priority: "high", title: "Follow-up: sem resposta à abordagem", detail: "Enviada há 8 dias por whatsapp.", company_id: id, company_name: "OdontoMaxx", deal_id: null, days: 8 };

describe("sugestões → tarefa", () => {
  it("chaves válidas", () => {
    expect(isSuggestionKey(`no_reply:${id}`)).toBe(true);
    expect(isSuggestionKey(`stalled:${id}:contacted`)).toBe(true);
    expect(isSuggestionKey("drop table")).toBe(false);
    expect(isSuggestionKey(`hot:${id}; delete`)).toBe(false);
  });
  it("título, prioridade e vencimento", () => {
    const now = new Date("2026-12-18T20:00:00-03:00");
    const t = taskFromSuggestion(s, now);
    expect(t.title).toBe("Fazer follow-up com OdontoMaxx");
    expect(t.priority).toBe("high");
    expect(t.due_date).toBe(new Date("2026-12-19T23:59:00-03:00").toISOString());
    expect(t.suggestion_key).toBe(s.key);
    expect(taskFromSuggestion({ ...s, priority: "low" }, now).due_date).toBe(new Date("2026-12-21T23:59:00-03:00").toISOString());
    expect(taskFromSuggestion({ ...s, priority: "x" }, now).priority).toBe("medium");
  });
  it("data em Brasília vira o dia certo perto da meia-noite UTC", () => {
    expect(dateInBrasilia(new Date("2026-12-19T01:30:00Z"), 0)).toBe("2026-12-18");
  });
});

describe("período e percentuais", () => {
  const now = new Date("2026-12-18T12:00:00Z");
  it("padrão 90 dias; inválido cai no padrão", () => {
    expect(parsePeriod(undefined, now).key).toBe("90d");
    expect(parsePeriod("xyz", now).key).toBe("90d");
    expect(parsePeriod("30d", now).from.toISOString()).toBe("2026-11-18T12:00:00.000Z");
    expect(parsePeriod("all", now).from.getUTCFullYear()).toBe(2000);
  });
  it("pct", () => {
    expect(pct(1, 3)).toBe(33.3);
    expect(pct(0, 0)).toBeNull();
    expect(pct(5, 5)).toBe(100);
  });
  it("funil com conversões", () => {
    const rows = funnelRows({ found: 20, analyzed: 6, hot: 1, approached: 1, replied: 0, meeting: 0, proposal: 0, won: 0 });
    expect(rows[0]).toMatchObject({ value: 20, fromPrev: null, fromTop: 100 });
    expect(rows[1]).toMatchObject({ value: 6, fromPrev: 30, fromTop: 30 });
    expect(rows[2]).toMatchObject({ value: 1, fromPrev: 16.7 });
    expect(rows[5]).toMatchObject({ value: 0, fromPrev: null });
  });
});
