import { z } from "zod";

// Camada de IA — contrato, preços, orçamento e roteador. Puro e testável (sem rede, sem banco).
// O servidor monta as dependências reais em src/lib/ai/router.ts.

export type ProviderId = "anthropic" | "openai" | "google";
export type AiTask = "test" | "audit" | "lead_score" | "sdr_draft" | "bot_reply";

/** Pedido para um provedor: um sistema, um prompt e a forma exata da resposta (JSON Schema). */
export type ProviderRequest = {
  model: string;
  system: string;
  prompt: string;
  toolName: string;
  toolDescription: string;
  jsonSchema: Record<string, unknown>;
  maxTokens: number;
  /** Arquivos (áudio/imagem) em base64 — usados por provedores multimodais (Gemini). */
  attachments?: { mimeType: string; data: string }[];
};

export type ProviderResult = { output: unknown; tokensInput: number; tokensOutput: number; model: string };

/** Contrato que todo provedor implementa (Claude agora; OpenAI/Gemini depois, sem mudar quem chama). */
export interface AiProvider {
  readonly id: ProviderId;
  configured(): boolean;
  generate(req: ProviderRequest): Promise<ProviderResult>;
}

export class AiError extends Error {
  constructor(
    readonly code: "not_configured" | "budget" | "auth" | "rate_limit" | "overloaded" | "timeout" | "network" | "bad_output" | "provider",
    readonly userMessage: string,
    message?: string,
  ) {
    super(message ?? userMessage);
  }
}

// ---------- Preços (USD por milhão de tokens; tabela oficial em 2026-12-18) ----------
export const PRICES: Record<string, { input: number; output: number }> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-opus-5-5": { input: 4, output: 20 },
  // Gemini (plano pago; no gratuito o custo registrado é zero — GEMINI_TIER=free)
  "gemini-3.5-flash-lite": { input: 0.3, output: 2.5 },
  "gemini-3.1-flash-lite": { input: 0.25, output: 1.5 },
  "gemini-2.5-flash-lite": { input: 0.1, output: 0.4 },
};
/** Modelo desconhecido: usa o preço mais alto da tabela (estimativa conservadora). */
const FALLBACK_PRICE = { input: 4, output: 20 };

export function estimateCost(model: string, tokensInput: number, tokensOutput: number): number {
  const p = PRICES[model] ?? FALLBACK_PRICE;
  return Math.round(((tokensInput * p.input + tokensOutput * p.output) / 1_000_000) * 1e6) / 1e6;
}

/** Pior caso antes da chamada: ~1 token a cada 3 caracteres de entrada + saída máxima. */
export function worstCaseCost(model: string, inputChars: number, maxTokens: number): number {
  return estimateCost(model, Math.ceil(inputChars / 3) + 600, maxTokens);
}

// ---------- Configuração por tarefa ----------
const DEFAULT_MODEL: Record<AiTask, string> = {
  test: "claude-haiku-5-5",
  lead_score: "claude-haiku-5-5",
  // Haiku em tudo por padrão (orçamento baixo, D-036). Sonnet só por env AI_MODEL_<TAREFA>.
  audit: "claude-haiku-5-5",
  sdr_draft: "claude-haiku-5-5",
  bot_reply: "gemini-3.5-flash-lite",
};

type Env = Record<string, string | undefined>;

/** Tarefas que usam o Gemini (plano gratuito) quando há GEMINI_API_KEY (D-091). */
const GEMINI_FIRST: AiTask[] = ["bot_reply", "audit", "lead_score", "sdr_draft"];

export function providerFor(task: AiTask, env: Env): ProviderId {
  const gemini = task === "bot_reply" || (GEMINI_FIRST.includes(task) && !!env.GEMINI_API_KEY?.trim());
  const fallback = gemini ? "google" : (env.AI_PROVIDER ?? "anthropic");
  const v = (env[`AI_PROVIDER_${task.toUpperCase()}`] ?? fallback).trim();
  return v === "openai" || v === "google" ? v : "anthropic";
}

export function modelFor(task: AiTask, env: Env): string {
  const own = (env[`AI_MODEL_${task.toUpperCase()}`] ?? "").trim();
  if (own) return own;
  if (providerFor(task, env) === "google") return env.GEMINI_MODEL?.trim() || DEFAULT_MODEL.bot_reply;
  return DEFAULT_MODEL[task];
}

export function positiveNumber(v: string | undefined, fallback: number): number {
  const n = Number.parseFloat((v ?? "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

// ---------- Orçamento ----------
export type Budget = { monthLimit: number; dayLimit: number | null; spentMonth: number; spentDay: number };

/** Bloqueia se o limite já foi atingido ou se o pior caso desta chamada passaria do limite. */
export function checkBudget(b: Budget, worstCase: number): { ok: true } | { ok: false; reason: string } {
  const fmt = (n: number) => `US$ ${n.toFixed(2)}`;
  if (b.spentMonth + worstCase > b.monthLimit)
    return { ok: false, reason: `Limite mensal de IA atingido (${fmt(b.spentMonth)} de ${fmt(b.monthLimit)}). Ajuste em Configurações.` };
  if (b.dayLimit !== null && b.spentDay + worstCase > b.dayLimit)
    return { ok: false, reason: `Limite diário de IA atingido (${fmt(b.spentDay)} de ${fmt(b.dayLimit)}). Tente amanhã ou ajuste em Configurações.` };
  return { ok: true };
}

// ---------- Roteador ----------
/** JSON Schema do zod para input_schema de ferramenta (sem a chave "$schema"). */
export function toToolSchema(schema: z.ZodType): Record<string, unknown> {
  const { $schema: _drop, ...rest } = z.toJSONSchema(schema, { target: "draft-7", io: "input" }) as Record<string, unknown>;
  void _drop;
  return rest;
}

export type AiLogEntry = {
  provider: ProviderId; model: string; task_type: AiTask; tokens_input: number; tokens_output: number;
  estimated_cost: number; execution_time_ms: number; status: "success" | "error"; error_message: string | null;
  company_id: string | null; campaign_id: string | null;
};

export type RouterDeps = {
  provider: (id: ProviderId) => AiProvider | null;
  env: Env;
  loadBudget: () => Promise<Budget>;
  log: (entry: AiLogEntry) => Promise<string | null>;
  now?: () => number;
};

export type AiCall<T extends z.ZodType> = {
  task: AiTask;
  system: string;
  prompt: string;
  attachments?: { mimeType: string; data: string }[];
  schema: T;
  toolName: string;
  toolDescription: string;
  maxTokens?: number;
  companyId?: string | null;
  campaignId?: string | null;
};

export type AiResult<T> = { data: T; logId: string | null; cost: number; model: string; provider: ProviderId };

/**
 * Executa uma tarefa de IA: escolhe provedor/modelo, confere orçamento, chama, valida a saída (zod)
 * e registra em ai_logs (sucesso ou erro). Lança AiError com mensagem amigável.
 */
export async function runAiCore<T extends z.ZodType>(deps: RouterDeps, call: AiCall<T>): Promise<AiResult<z.infer<T>>> {
  const now = deps.now ?? Date.now;
  const providerId = providerFor(call.task, deps.env);
  const provider = deps.provider(providerId);
  if (!provider || !provider.configured())
    throw new AiError("not_configured", `Provedor de IA "${providerId}" não configurado. Defina a chave no servidor.`);

  const model = modelFor(call.task, deps.env);
  const maxTokens = call.maxTokens ?? 1500;
  const free = providerId === "google" && (deps.env.GEMINI_TIER ?? "free").trim() === "free";
  const cost = (m: string, i: number, o: number) => (free ? 0 : estimateCost(m, i, o));
  // Gemini gratuito não gasta: não passa pelo orçamento (o limite do Google é por requisições)
  if (!free) {
    const budget = await deps.loadBudget();
    const gate = checkBudget(budget, worstCaseCost(model, call.system.length + call.prompt.length, maxTokens));
    if (!gate.ok) throw new AiError("budget", gate.reason);
  }

  const started = now();
  const base = { provider: providerId, task_type: call.task, company_id: call.companyId ?? null, campaign_id: call.campaignId ?? null };
  let result: ProviderResult;
  try {
    result = await provider.generate({
      model, system: call.system, prompt: call.prompt, toolName: call.toolName, toolDescription: call.toolDescription,
      jsonSchema: toToolSchema(call.schema), maxTokens, attachments: call.attachments,
    });
  } catch (err) {
    const e = err instanceof AiError ? err : new AiError("provider", "Falha ao consultar a IA.", String(err));
    // tokens consumidos mesmo com falha (ex.: resposta cortada) também contam no orçamento
    const spent = (err as { usage?: { tokensInput: number; tokensOutput: number; model: string } }).usage;
    const tIn = spent?.tokensInput ?? 0;
    const tOut = spent?.tokensOutput ?? 0;
    await deps.log({ ...base, model: spent?.model ?? model, tokens_input: tIn, tokens_output: tOut,
      estimated_cost: cost(spent?.model ?? model, tIn, tOut), execution_time_ms: now() - started,
      status: "error", error_message: `${e.code}: ${e.message}`.slice(0, 500) });
    throw e;
  }

  const callCost = cost(result.model, result.tokensInput, result.tokensOutput);
  const usage = { model: result.model, tokens_input: result.tokensInput, tokens_output: result.tokensOutput, estimated_cost: callCost, execution_time_ms: now() - started };
  const parsed = call.schema.safeParse(result.output);
  if (!parsed.success) {
    await deps.log({ ...base, ...usage, status: "error", error_message: `bad_output: ${parsed.error.message}`.slice(0, 500) });
    throw new AiError("bad_output", "A IA respondeu fora do formato esperado. Nada foi gravado; tente de novo.");
  }
  const logId = await deps.log({ ...base, ...usage, status: "success", error_message: null });
  return { data: parsed.data, logId, cost: callCost, model: result.model, provider: providerId };
}
