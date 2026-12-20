import "server-only";

// Cliente da UazAPI (Orkesio) — mesmos endpoints usados pelo Agente Financeiro: /send/text, /message/download, /instance/status.

export class UazError extends Error {
  constructor(message: string, readonly status = 0) { super(message); }
}

const cfg = () => ({ base: (process.env.UAZAPI_BASE_URL ?? "").trim().replace(/\/+$/, ""), token: (process.env.UAZAPI_INSTANCE_TOKEN ?? "").trim() });
export const uazConfigured = () => { const c = cfg(); return /^https:\/\//.test(c.base) && c.token.length > 0; };
export const instanceToken = () => cfg().token;

async function call(path: string, init: { method: "GET" | "POST"; body?: unknown; timeoutMs?: number }) {
  const c = cfg();
  if (!uazConfigured()) throw new UazError("UazAPI não configurada (UAZAPI_BASE_URL / UAZAPI_INSTANCE_TOKEN).");
  let res: Response;
  try {
    res = await fetch(`${c.base}${path}`, {
      method: init.method,
      headers: { token: c.token, accept: "application/json", ...(init.body ? { "content-type": "application/json" } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(init.timeoutMs ?? 30_000),
      cache: "no-store",
    });
  } catch (e) {
    throw new UazError(`Sem conexão com a UazAPI (${e instanceof Error ? e.name : "erro"}).`);
  }
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try { json = text ? JSON.parse(text) : {}; } catch { /* resposta não-JSON */ }
  if (!res.ok) throw new UazError(`UazAPI HTTP ${res.status}: ${String(json.error ?? json.message ?? text).slice(0, 200)}`, res.status);
  return json;
}

/** Envia texto. `delayMs` mostra "digitando…" antes de enviar (quando a instância suporta). */
export async function sendText(phone: string, text: string, delayMs = 0): Promise<string | null> {
  const r = await call("/send/text", { method: "POST", body: { number: phone, text, delay: delayMs, readchat: true }, timeoutMs: 30_000 + delayMs });
  return String(r.messageid ?? r.id ?? (r.message as Record<string, unknown> | undefined)?.messageid ?? "") || null;
}

const MAX_MEDIA = 8 * 1024 * 1024;

/** Baixa áudio/imagem recebidos (até 8 MB) e devolve em base64. */
export async function downloadMedia(messageId: string): Promise<{ mimeType: string; data: string } | null> {
  const r = await call("/message/download", { method: "POST", body: { id: messageId, return_link: true } });
  const url = String(r.fileURL ?? r.fileUrl ?? "");
  if (!/^https:\/\//.test(url)) return null;
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000), cache: "no-store" });
  if (!res.ok || !res.body) return null;
  if (Number(res.headers.get("content-length") ?? 0) > MAX_MEDIA) return null;
  // Lê em partes e para ao passar do limite (não carrega arquivos enormes na memória)
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.byteLength;
    if (size > MAX_MEDIA) return null;
    chunks.push(chunk);
  }
  const buf = Buffer.concat(chunks);
  const mimeType = String(r.mimetype ?? res.headers.get("content-type") ?? "application/octet-stream").split(";")[0];
  return { mimeType, data: buf.toString("base64") };
}

/** Status da instância (conectada ou não). */
export async function instanceStatus(): Promise<{ connected: boolean; detail: string }> {
  try {
    const r = await call("/instance/status", { method: "GET", timeoutMs: 10_000 });
    const raw = JSON.stringify(r).toLowerCase();
    const connected = /"connected":true|"status":"connected"|"state":"open"/.test(raw);
    return { connected, detail: connected ? "Conectado" : "Desconectado" };
  } catch (e) {
    return { connected: false, detail: e instanceof Error ? e.message : "Erro" };
  }
}
