import { AiError, type AiProvider, type ProviderRequest, type ProviderResult } from "@/lib/ai/core";

// Provedor Claude (Anthropic Messages API) via fetch — sem SDK extra.
// Saída estruturada: uma ferramenta com input_schema e tool_choice forçado; o "input" da ferramenta é o JSON.

const ENDPOINT = "https://api.anthropic.com/v1/messages";
const VERSION = "2023-06-01";

type Fetch = typeof fetch;

export function createAnthropicProvider(opts: { apiKey?: string; fetchImpl?: Fetch; timeoutMs?: number; retryDelayMs?: number } = {}): AiProvider {
  const key = () => (opts.apiKey ?? process.env.ANTHROPIC_API_KEY ?? "").trim();
  const doFetch = opts.fetchImpl ?? fetch;
  const timeoutMs = opts.timeoutMs ?? 90_000;
  const retryDelayMs = opts.retryDelayMs ?? 2_000;

  async function once(req: ProviderRequest): Promise<Response> {
    try {
      return await doFetch(ENDPOINT, {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": key(), "anthropic-version": VERSION },
        body: JSON.stringify({
          model: req.model,
          max_tokens: req.maxTokens,
          system: req.system,
          messages: [{ role: "user", content: req.prompt }],
          tools: [{ name: req.toolName, description: req.toolDescription, input_schema: req.jsonSchema }],
          tool_choice: { type: "tool", name: req.toolName },
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      const timeout = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
      throw timeout
        ? new AiError("timeout", "A IA demorou demais para responder. Tente de novo.", String(err))
        : new AiError("network", "Sem conexão com a Anthropic. Verifique a internet do servidor.", String(err));
    }
  }

  return {
    id: "anthropic",
    configured: () => key().length > 0,
    async generate(req): Promise<ProviderResult> {
      if (!key()) throw new AiError("not_configured", "Chave da Anthropic não configurada (ANTHROPIC_API_KEY).");
      let res = await once(req);
      // uma nova tentativa para sobrecarga/limite/erro temporário
      if (res.status === 429 || res.status === 529 || res.status >= 500) {
        await new Promise((r) => setTimeout(r, retryDelayMs));
        res = await once(req);
      }
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        const detail = `HTTP ${res.status}: ${body.slice(0, 300)}`;
        if (res.status === 401 || res.status === 403) throw new AiError("auth", "Chave da Anthropic inválida ou sem permissão.", detail);
        if (res.status === 429) throw new AiError("rate_limit", "Limite de uso da Anthropic atingido. Aguarde um pouco.", detail);
        if (res.status === 529 || res.status >= 500) throw new AiError("overloaded", "A Anthropic está instável no momento. Tente mais tarde.", detail);
        if (res.status === 400 && /credit|billing|balance/i.test(body))
          throw new AiError("auth", "Conta da Anthropic sem créditos. Adicione saldo no console da Anthropic.", detail);
        throw new AiError("provider", "A Anthropic recusou o pedido.", detail);
      }
      const json = (await res.json()) as {
        model?: string; stop_reason?: string;
        content?: Array<{ type: string; name?: string; input?: unknown }>;
        usage?: { input_tokens?: number; output_tokens?: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number };
      };
      const u = json.usage ?? {};
      const tokensInput = (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0);
      const block = json.content?.find((c) => c.type === "tool_use" && c.name === req.toolName);
      const result = { tokensInput, tokensOutput: u.output_tokens ?? 0, model: json.model ?? req.model };
      if (!block) {
        const why = json.stop_reason === "max_tokens" ? "resposta cortada (limite de tokens)" : "sem resposta estruturada";
        throw Object.assign(new AiError("bad_output", "A IA respondeu fora do formato esperado.", why), { usage: result });
      }
      return { output: block.input, ...result };
    },
  };
}
