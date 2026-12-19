import { AiError, type AiProvider, type ProviderRequest, type ProviderResult } from "@/lib/ai/core";

// Provedor Gemini (Google AI Studio, generateContent) via fetch — sem SDK.
// Resposta em JSON (responseMimeType); o formato é descrito nas instruções e validado com zod pelo roteador.
// Aceita áudio/imagem em base64 (inline_data) — usado pelo bot de WhatsApp.

const BASE = "https://generativelanguage.googleapis.com/v1beta/models";
type Fetch = typeof fetch;

export function createGeminiProvider(opts: { apiKey?: string; fetchImpl?: Fetch; timeoutMs?: number; retryDelayMs?: number } = {}): AiProvider {
  const key = () => (opts.apiKey ?? process.env.GEMINI_API_KEY ?? process.env.GOOGLE_AI_API_KEY ?? "").trim();
  const doFetch = opts.fetchImpl ?? fetch;
  const timeoutMs = opts.timeoutMs ?? 60_000;
  const retryDelayMs = opts.retryDelayMs ?? 2_000;

  async function once(req: ProviderRequest): Promise<Response> {
    const parts: Record<string, unknown>[] = [{ text: req.prompt }];
    for (const a of req.attachments ?? []) parts.push({ inline_data: { mime_type: a.mimeType, data: a.data } });
    try {
      return await doFetch(`${BASE}/${encodeURIComponent(req.model)}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key() },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: `${req.system}\n\nFormato da resposta (JSON Schema): ${JSON.stringify(req.jsonSchema)}` }] },
          contents: [{ role: "user", parts }],
          generationConfig: { responseMimeType: "application/json", maxOutputTokens: req.maxTokens, temperature: 0.6 },
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      const timeout = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
      throw timeout
        ? new AiError("timeout", "O Gemini demorou demais para responder.", String(err))
        : new AiError("network", "Sem conexão com o Gemini.", String(err));
    }
  }

  return {
    id: "google",
    configured: () => key().length > 0,
    async generate(req): Promise<ProviderResult> {
      if (!key()) throw new AiError("not_configured", "Chave do Gemini não configurada (GEMINI_API_KEY).");
      let res = await once(req);
      if (res.status === 429 || res.status >= 500) {
        await new Promise((r) => setTimeout(r, retryDelayMs));
        res = await once(req);
      }
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        const detail = `HTTP ${res.status}: ${body.slice(0, 300)}`;
        if (res.status === 401 || res.status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/.test(body)) throw new AiError("auth", "Chave do Gemini inválida ou sem permissão.", detail);
        if (res.status === 402 || /prepayment credits|billing/i.test(body))
          throw new AiError("auth", "Créditos do Gemini esgotados: a chave está num projeto com cobrança pré-paga. Use uma chave de projeto sem faturamento (plano gratuito) ou adicione saldo no AI Studio.", detail);
        if (res.status === 429) throw new AiError("rate_limit", "Limite do Gemini atingido (plano gratuito tem limite por minuto/dia).", detail);
        if (res.status >= 500) throw new AiError("overloaded", "O Gemini está instável no momento.", detail);
        throw new AiError("provider", "O Gemini recusou o pedido.", detail);
      }
      const json = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
        usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
        modelVersion?: string;
      };
      const u = json.usageMetadata ?? {};
      const usage = { tokensInput: u.promptTokenCount ?? 0, tokensOutput: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0), model: req.model };
      const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
      let output: unknown;
      try {
        output = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ""));
      } catch {
        throw Object.assign(new AiError("bad_output", "O Gemini respondeu fora do formato esperado.", `finish=${json.candidates?.[0]?.finishReason}`), { usage });
      }
      return { output, ...usage };
    },
  };
}
