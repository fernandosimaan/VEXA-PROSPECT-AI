import { describe, expect, it } from "vitest";
import { formatBRL, metricsSchema, plural } from "@/lib/dashboard";

const base = {
  total_companies: 3, active_leads: 2, open_deals: 1, open_deals_value: "5000.00", pending_tasks: 4,
  overdue_tasks: 1, open_proposals: 2, open_proposals_value: 9600, won_deals: 1, closed_revenue: "4800.00",
  generated_at: "2026-12-16T18:00:00Z",
};

describe("metricsSchema", () => {
  it("converte numeric vindo como string", () => {
    const m = metricsSchema.parse(base);
    expect(m.closed_revenue).toBe(4800);
    expect(m.open_deals_value).toBe(5000);
  });
  it("rejeita valores ausentes ou inválidos", () => {
    expect(metricsSchema.safeParse({ ...base, closed_revenue: "abc" }).success).toBe(false);
    const rest: Record<string, unknown> = { ...base };
    delete rest.won_deals;
    expect(metricsSchema.safeParse(rest).success).toBe(false);
    expect(metricsSchema.safeParse(null).success).toBe(false);
  });
});

describe("formatação", () => {
  it("BRL sem centavos", () => expect(formatBRL(4800).replace(/\s/g, " ")).toBe("R$ 4.800"));
  it("plural", () => {
    expect(plural(1, "atrasada", "atrasadas")).toBe("1 atrasada");
    expect(plural(3, "atrasada", "atrasadas")).toBe("3 atrasadas");
  });
});
