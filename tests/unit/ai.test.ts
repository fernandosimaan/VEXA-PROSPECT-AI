import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { AiError, checkBudget, estimateCost, modelFor, providerFor, runAiCore, worstCaseCost, type AiLogEntry, type AiProvider, type Budget } from "@/lib/ai/core";
import { createAnthropicProvider } from "@/lib/ai/providers/anthropic";

describe("preços e custo", () => {
  it("calcula pelo preço oficial", () => {
    expect(estimateCost("claude-haiku-5-5", 1_000_000, 1_000_000)).toBe(0.6);
    expect(estimateCost("claude-sonnet-5-5", 2000, 500)).toBe(0.009);
  });
  it("modelo desconhecido usa o preço mais alto", () => expect(estimateCost("x", 1_000_000, 0)).toBe(4));
  it("pior caso inclui saída máxima", () => expect(worstCaseCost("claude-haiku-5-5", 3000, 1000)).toBeCloseTo((1600 * 0.1 + 1000 * 0.5) / 1e6, 9));
});

describe("configuração por tarefa", () => {
  it("modelos padrão e sobrescrita por env", () => {
    expect(modelFor("audit", {})).toBe("claude-sonnet-5-5");
    expect(modelFor("lead_score", {})).toBe("claude-haiku-5-5");
    expect(modelFor("audit", { AI_MODEL_AUDIT: "claude-opus-5-5" })).toBe("claude-opus-5-5");
  });
  it("provedor padrão anthropic; valor inválido cai no padrão", () => {
    expect(providerFor("test", {})).toBe("anthropic");
    expect(providerFor("audit", { AI_PROVIDER: "openai" })).toBe("openai");
    expect(providerFor("audit", { AI_PROVIDER: "openai", AI_PROVIDER_AUDIT: "google" })).toBe("google");
    expect(providerFor("audit", { AI_PROVIDER: "xyz" })).toBe("anthropic");
  });
});

describe("orçamento", () => {
  const b: Budget = { monthLimit: 10, dayLimit: 1, spentMonth: 9.5, spentDay: 0.2 };
  it("libera dentro do limite", () => expect(checkBudget(b, 0.1).ok).toBe(true));
  it("bloqueia mês", () => expect(checkBudget(b, 0.6)).toMatchObject({ ok: false, reason: expect.stringContaining("mensal") }));
  it("bloqueia dia", () => expect(checkBudget({ ...b, spentMonth: 0, spentDay: 0.95 }, 0.1)).toMatchObject({ ok: false, reason: expect.stringContaining("diário") }));
  it("sem limite diário", () => expect(checkBudget({ ...b, dayLimit: null, spentMonth: 0, spentDay: 50 }, 0.1).ok).toBe(true));
});

// ---------- roteador ----------
const schema = z.object({ ok: z.boolean(), message: z.string() });
const call = { task: "test" as const, system: "s", prompt: "p", schema, toolName: "t", toolDescription: "d", companyId: "c1" };
const okBudget = async (): Promise<Budget> => ({ monthLimit: 10, dayLimit: null, spentMonth: 0, spentDay: 0 });

function deps(provider: AiProvider | null, budget = okBudget) {
  const logs: AiLogEntry[] = [];
  return { logs, d: { provider: () => provider, env: {}, loadBudget: budget, log: async (e: AiLogEntry) => (logs.push(e), "log-1"), now: () => 1000 } };
}
const fake = (impl: AiProvider["generate"], configured = true): AiProvider => ({ id: "anthropic", configured: () => configured, generate: impl });

describe("runAiCore", () => {
  it("sucesso: valida, calcula custo e registra", async () => {
    const gen = vi.fn(async () => ({ output: { ok: true, message: "oi" }, tokensInput: 1000, tokensOutput: 100, model: "claude-haiku-5-5" }));
    const { d, logs } = deps(fake(gen));
    const r = await runAiCore(d, call);
    expect(r).toMatchObject({ data: { ok: true, message: "oi" }, logId: "log-1", provider: "anthropic" });
    expect((gen.mock.calls as unknown as [Record<string, unknown>][])[0][0]).toMatchObject({ model: "claude-haiku-5-5", maxTokens: 1500, jsonSchema: { type: "object", required: ["ok", "message"] } });
    expect(logs).toEqual([expect.objectContaining({ status: "success", tokens_input: 1000, tokens_output: 100, estimated_cost: 0.00015, company_id: "c1", task_type: "test" })]);
  });
  it("provedor não configurado não chama nem registra", async () => {
    const gen = vi.fn();
    const { d, logs } = deps(fake(gen, false));
    await expect(runAiCore(d, call)).rejects.toMatchObject({ code: "not_configured" });
    expect(gen).not.toHaveBeenCalled();
    expect(logs).toHaveLength(0);
  });
  it("orçamento estourado bloqueia antes da chamada", async () => {
    const gen = vi.fn();
    const { d } = deps(fake(gen), async () => ({ monthLimit: 1, dayLimit: null, spentMonth: 1, spentDay: 0 }));
    await expect(runAiCore(d, call)).rejects.toMatchObject({ code: "budget" });
    expect(gen).not.toHaveBeenCalled();
  });
  it("saída fora do schema: erro registrado com custo, nada retornado", async () => {
    const { d, logs } = deps(fake(async () => ({ output: { ok: "sim" }, tokensInput: 10, tokensOutput: 10, model: "claude-haiku-5-5" })));
    await expect(runAiCore(d, call)).rejects.toMatchObject({ code: "bad_output" });
    expect(logs[0]).toMatchObject({ status: "error", tokens_input: 10 });
    expect(logs[0].error_message).toMatch(/^bad_output/);
  });
  it("erro do provedor é registrado e repassado", async () => {
    const { d, logs } = deps(fake(async () => { throw new AiError("auth", "Chave inválida"); }));
    await expect(runAiCore(d, call)).rejects.toMatchObject({ code: "auth", userMessage: "Chave inválida" });
    expect(logs[0]).toMatchObject({ status: "error", estimated_cost: 0 });
  });
});

// ---------- provedor Claude (fetch simulado) ----------
const res = (status: number, body: unknown) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
const req = { model: "claude-haiku-5-5", system: "s", prompt: "p", toolName: "t", toolDescription: "d", jsonSchema: { type: "object" }, maxTokens: 100 };

describe("provedor Anthropic", () => {
  it("monta o pedido com ferramenta forçada e lê o resultado", async () => {
    const f = vi.fn(async () => res(200, { model: "claude-haiku-5-5", content: [{ type: "tool_use", name: "t", input: { a: 1 } }], usage: { input_tokens: 50, output_tokens: 7, cache_read_input_tokens: 5 } }));
    const p = createAnthropicProvider({ apiKey: "k", fetchImpl: f as unknown as typeof fetch });
    expect(await p.generate(req)).toEqual({ output: { a: 1 }, tokensInput: 55, tokensOutput: 7, model: "claude-haiku-5-5" });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    expect(init.headers).toMatchObject({ "x-api-key": "k", "anthropic-version": "2023-06-01" });
    expect(JSON.parse(String(init.body))).toMatchObject({ tool_choice: { type: "tool", name: "t" }, tools: [{ name: "t", input_schema: { type: "object" } }] });
  });
  it("sem chave: não configurado", async () => {
    const p = createAnthropicProvider({ apiKey: "" });
    expect(p.configured()).toBe(false);
    await expect(p.generate(req)).rejects.toMatchObject({ code: "not_configured" });
  });
  it.each([[401, "auth"], [400, "provider"]])("HTTP %i → %s (sem nova tentativa)", async (status, code) => {
    const f = vi.fn(async () => res(status, "{}"));
    await expect(createAnthropicProvider({ apiKey: "k", fetchImpl: f as unknown as typeof fetch }).generate(req)).rejects.toMatchObject({ code });
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("sem créditos é explicado", async () => {
    const f = vi.fn(async () => res(400, '{"error":{"message":"Your credit balance is too low"}}'));
    await expect(createAnthropicProvider({ apiKey: "k", fetchImpl: f as unknown as typeof fetch }).generate(req)).rejects.toMatchObject({ userMessage: expect.stringContaining("créditos") });
  });
  it("529 tenta de novo uma vez", async () => {
    const f = vi.fn().mockResolvedValueOnce(res(529, "{}")).mockResolvedValueOnce(res(200, { content: [{ type: "tool_use", name: "t", input: {} }], usage: {} }));
    const out = await createAnthropicProvider({ apiKey: "k", fetchImpl: f as unknown as typeof fetch, retryDelayMs: 0 }).generate(req);
    expect(f).toHaveBeenCalledTimes(2);
    expect(out.output).toEqual({});
  });
  it("resposta cortada carrega o uso para o log", async () => {
    const f = vi.fn(async () => res(200, { stop_reason: "max_tokens", content: [{ type: "text", text: "..." }], usage: { input_tokens: 9, output_tokens: 100 } }));
    await expect(createAnthropicProvider({ apiKey: "k", fetchImpl: f as unknown as typeof fetch }).generate(req)).rejects.toMatchObject({ code: "bad_output", usage: { tokensOutput: 100 } });
  });
  it("falha de rede", async () => {
    const f = vi.fn(async () => { throw new TypeError("fetch failed"); });
    await expect(createAnthropicProvider({ apiKey: "k", fetchImpl: f as unknown as typeof fetch }).generate(req)).rejects.toMatchObject({ code: "network" });
  });
});

import { toToolSchema } from "@/lib/ai/core";
describe("schema de ferramenta", () => {
  it("objeto sem $schema", () => {
    const s = toToolSchema(z.object({ a: z.string(), n: z.number().int().min(0).max(100) }));
    expect(s.$schema).toBeUndefined();
    expect(s).toMatchObject({ type: "object", properties: { a: { type: "string" }, n: { type: "integer", minimum: 0, maximum: 100 } } });
  });
});

import { aiBudgetSchema } from "@/lib/ai/validation";
describe("orçamento (formulário)", () => {
  it("aceita vírgula e diário vazio", () => expect(aiBudgetSchema.parse({ month_limit: "12,50", day_limit: "" })).toEqual({ month_limit: 12.5, day_limit: null }));
  it("diário maior que mensal é recusado", () => expect(aiBudgetSchema.safeParse({ month_limit: "5", day_limit: "6" }).success).toBe(false));
  it("zero e texto são recusados", () => {
    expect(aiBudgetSchema.safeParse({ month_limit: "0", day_limit: "" }).success).toBe(false);
    expect(aiBudgetSchema.safeParse({ month_limit: "abc", day_limit: "" }).success).toBe(false);
  });
});
