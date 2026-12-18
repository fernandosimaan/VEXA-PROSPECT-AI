import { describe, expect, it } from "vitest";
import {
  STAGES, dealSchema, dueDateToISO, formatDate, isOverdue, isoToDateInput, moneyInput, parseBRL, proposalSchema, taskSchema,
} from "@/lib/crm/pipeline";

const U = "00000000-0000-4000-8000-000000000001";

describe("etapas", () => {
  it("12 etapas na ordem do manual", () => {
    expect(STAGES).toHaveLength(12);
    expect(STAGES[0].id).toBe("new_lead");
    expect(STAGES.at(-1)!.id).toBe("lost");
  });
});

describe("parseBRL", () => {
  it.each([
    ["1234", 1234], ["1.234,56", 1234.56], ["R$ 1.500", 1500], ["1234.5", 1234.5], ["0,99", 0.99], ["3.000.000", 3000000], ["", null],
  ])("%s → %s", (i, o) => expect(parseBRL(i)).toBe(o));
  it.each(["abc", "1,2,3", "-5", "1.234.567,891"])("inválido: %s", (i) => expect(Number.isNaN(parseBRL(i)!)).toBe(true));
});

describe("datas", () => {
  it("vencimento = fim do dia em Brasília", () => expect(dueDateToISO("2026-12-20")).toBe("2026-12-21T02:59:00.000Z"));
  it("ida e volta", () => expect(isoToDateInput(dueDateToISO("2026-12-20"))).toBe("2026-12-20"));
  it("inválida", () => expect(dueDateToISO("20/12/2026")).toBe("invalid"));
  it("atrasada só se pendente e vencida", () => {
    const now = new Date("2026-12-22T12:00:00Z");
    expect(isOverdue("2026-12-21T02:59:00Z", "pending", now)).toBe(true);
    expect(isOverdue("2026-12-21T02:59:00Z", "done", now)).toBe(false);
    expect(isOverdue(null, "pending", now)).toBe(false);
  });
  it("formata data simples sem pular dia por fuso", () => expect(formatDate("2026-12-20")).toBe("20/12/2026"));
});

const deal = { company_id: U, contact_id: "", service_id: "", responsible_user: "", stage: "new_lead",
  estimated_value: "", probability: "", expected_close_date: "", lost_reason: "" };

describe("dealSchema", () => {
  it("vazios viram null", () => {
    const d = dealSchema.parse({ ...deal, estimated_value: "2.500,00", probability: "40" });
    expect(d).toMatchObject({ contact_id: null, estimated_value: 2500, probability: 40, expected_close_date: null });
  });
  it("perdido exige motivo", () => {
    expect(dealSchema.safeParse({ ...deal, stage: "lost" }).success).toBe(false);
    expect(dealSchema.safeParse({ ...deal, stage: "lost", lost_reason: "Sem orçamento" }).success).toBe(true);
  });
  it("rejeita valor, probabilidade e etapa inválidos", () => {
    expect(dealSchema.safeParse({ ...deal, estimated_value: "dez" }).success).toBe(false);
    expect(dealSchema.safeParse({ ...deal, probability: "150" }).success).toBe(false);
    expect(dealSchema.safeParse({ ...deal, stage: "hack" }).success).toBe(false);
    expect(dealSchema.safeParse({ ...deal, contact_id: "x" }).success).toBe(false);
  });
});

describe("taskSchema e proposalSchema", () => {
  it("tarefa", () => {
    const t = taskSchema.parse({ title: "Ligar", description: "", due_date: "2026-12-20", priority: "high", assigned_to: "", company_id: U, deal_id: "" });
    expect(t.due_date).toBe("2026-12-21T02:59:00.000Z");
    expect(taskSchema.safeParse({ title: "Ligar", description: "", due_date: "x", priority: "high", assigned_to: "", company_id: "", deal_id: "" }).success).toBe(false);
  });
  it("proposta exige valor", () => {
    const base = { company_id: U, deal_id: "", service_id: "", status: "draft", valid_until: "", notes: "" };
    expect(proposalSchema.safeParse({ ...base, value: "" }).success).toBe(false);
    expect(proposalSchema.parse({ ...base, value: "3.000" }).value).toBe(3000);
  });
  it("valor para o campo", () => expect(moneyInput(1234.5)).toBe("1.234,50"));
});
