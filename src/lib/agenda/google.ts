import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Interval } from "@/lib/agenda/slots";

// Google Agenda via REST (sem SDK). O token de renovação fica cifrado na tabela google_credentials (só service_role).
// Uso do cliente service_role aqui é restrito a essa tabela e às reuniões, sempre depois da checagem de usuário (D-062).

export const GOOGLE_SCOPES = [
  "openid", "email",
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/calendar.freebusy",
];
const CAL = "https://www.googleapis.com/calendar/v3";

export class GoogleError extends Error {
  constructor(public kind: "not_configured" | "not_connected" | "revoked" | "api", message: string) { super(message); }
}

function cfg() {
  const id = process.env.GOOGLE_OAUTH_CLIENT_ID?.trim();
  const secret = process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim();
  const domain = process.env.CRM_DOMAIN?.trim();
  const base = process.env.APP_URL?.trim() || (domain ? `https://${domain}` : "http://localhost:3000");
  return { id, secret, redirect: `${base.replace(/\/$/, "")}/api/google/callback` };
}
export const googleConfigured = () => Boolean(cfg().id && cfg().secret);

// ---- cifra do token (AES-256-GCM; chave derivada do segredo do cliente OAuth)
function key() {
  const s = cfg().secret;
  if (!s) throw new GoogleError("not_configured", "GOOGLE_OAUTH_CLIENT_SECRET ausente.");
  return createHash("sha256").update(`vpa-google-token|${s}`).digest();
}
export function seal(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString("base64url")).join(".");
}
export function unseal(sealed: string): string {
  const [iv, tag, enc] = sealed.split(".").map((p) => Buffer.from(p, "base64url"));
  const d = createDecipheriv("aes-256-gcm", key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString("utf8");
}

// ---- OAuth
export function authUrl(state: string): string {
  const { id, redirect } = cfg();
  if (!id) throw new GoogleError("not_configured", "GOOGLE_OAUTH_CLIENT_ID ausente.");
  const q = new URLSearchParams({
    client_id: id, redirect_uri: redirect, response_type: "code", scope: GOOGLE_SCOPES.join(" "),
    access_type: "offline", prompt: "consent", include_granted_scopes: "true", state, login_hint: "vexaflows@gmail.com",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

async function tokenRequest(body: Record<string, string>) {
  const { id, secret } = cfg();
  if (!id || !secret) throw new GoogleError("not_configured", "Acesso do Google não configurado no servidor.");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: id, client_secret: secret, ...body }), cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, string>;
  if (!res.ok) {
    if (json.error === "invalid_grant") throw new GoogleError("revoked", "A conexão com o Google Agenda expirou ou foi revogada. Conecte de novo.");
    throw new GoogleError("api", `Google recusou o token (${json.error ?? res.status}).`);
  }
  return json;
}

function emailFromIdToken(idToken?: string): string | null {
  try { return JSON.parse(Buffer.from(idToken!.split(".")[1], "base64url").toString()).email ?? null; } catch { return null; }
}

/** Troca o código do callback e guarda a conexão. Devolve o e-mail conectado. */
export async function connectWithCode(code: string, userId: string): Promise<string | null> {
  const t = await tokenRequest({ code, grant_type: "authorization_code", redirect_uri: cfg().redirect });
  if (!t.refresh_token) throw new GoogleError("api", "O Google não devolveu o acesso permanente. Remova o acesso em myaccount.google.com/permissions e conecte de novo.");
  const granted = (t.scope ?? "").split(" ");
  const missing = GOOGLE_SCOPES.filter((s) => s.startsWith("https://") && !granted.includes(s));
  if (missing.length) throw new GoogleError("api", "Permissões da agenda não foram concedidas. Conecte de novo e marque todas as caixas.");
  const email = emailFromIdToken(t.id_token);
  const db = createAdminClient();
  const { error } = await db.from("google_credentials").upsert({ id: true, email, refresh_token_enc: seal(t.refresh_token), scopes: t.scope, connected_by: userId, connected_at: new Date().toISOString() });
  if (error) throw new GoogleError("api", "Não foi possível salvar a conexão.");
  return email;
}

export async function googleStatus(): Promise<{ configured: boolean; connected: boolean; email: string | null }> {
  if (!googleConfigured()) return { configured: false, connected: false, email: null };
  const { data } = await createAdminClient().from("google_credentials").select("email").eq("id", true).maybeSingle();
  return { configured: true, connected: Boolean(data), email: data?.email ?? null };
}

export async function disconnectGoogle(): Promise<void> {
  const db = createAdminClient();
  const { data } = await db.from("google_credentials").select("refresh_token_enc").eq("id", true).maybeSingle();
  if (data) {
    try { await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(unseal(data.refresh_token_enc))}`, { method: "POST" }); } catch { /* revogação é melhor esforço */ }
    await db.from("google_credentials").delete().eq("id", true);
  }
}

let cached: { token: string; until: number } | null = null;
async function accessToken(): Promise<string> {
  if (cached && cached.until > Date.now() + 60_000) return cached.token;
  const { data } = await createAdminClient().from("google_credentials").select("refresh_token_enc").eq("id", true).maybeSingle();
  if (!data) throw new GoogleError("not_connected", "Google Agenda não conectado.");
  const t = await tokenRequest({ refresh_token: unseal(data.refresh_token_enc), grant_type: "refresh_token" });
  cached = { token: t.access_token, until: Date.now() + Number(t.expires_in ?? 3000) * 1000 };
  return cached.token;
}

async function cal<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${CAL}${path}`, {
    ...init, cache: "no-store",
    headers: { authorization: `Bearer ${await accessToken()}`, "content-type": "application/json", ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 401) { cached = null; throw new GoogleError("revoked", "Acesso ao Google Agenda recusado. Conecte de novo."); }
  if (res.status === 204) return {} as T;
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new GoogleError("api", `Google Agenda: erro ${res.status}${json?.error?.message ? ` — ${json.error.message}` : ""}`);
  return json as T;
}

/** Compromissos ocupados no calendário principal (inclui eventos pessoais). */
export async function googleBusy(from: Date, to: Date): Promise<Interval[]> {
  const r = await cal<{ calendars?: Record<string, { busy?: { start: string; end: string }[]; errors?: unknown[] }> }>("/freeBusy", {
    method: "POST", body: JSON.stringify({ timeMin: from.toISOString(), timeMax: to.toISOString(), timeZone: "America/Sao_Paulo", items: [{ id: "primary" }] }),
  });
  const c = r.calendars?.primary;
  if (!c || c.errors?.length) throw new GoogleError("api", "Não foi possível ler a disponibilidade do Google Agenda.");
  return (c.busy ?? []).map((b) => ({ start: new Date(b.start), end: new Date(b.end) }));
}

/** Cria o evento com link do Google Meet. Sem convidados (o cliente recebe o link pelo WhatsApp). */
export async function createMeetEvent(e: { requestId: string; title: string; description: string; start: Date; end: Date }): Promise<{ eventId: string; meetLink: string | null }> {
  const r = await cal<{ id: string; hangoutLink?: string; conferenceData?: { entryPoints?: { entryPointType: string; uri: string }[] } }>(
    "/calendars/primary/events?conferenceDataVersion=1&sendUpdates=none", {
      method: "POST",
      body: JSON.stringify({
        summary: e.title, description: e.description,
        start: { dateTime: e.start.toISOString(), timeZone: "America/Sao_Paulo" },
        end: { dateTime: e.end.toISOString(), timeZone: "America/Sao_Paulo" },
        conferenceData: { createRequest: { requestId: e.requestId, conferenceSolutionKey: { type: "hangoutsMeet" } } },
        reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 30 }] },
      }),
    });
  const meet = r.hangoutLink ?? r.conferenceData?.entryPoints?.find((p) => p.entryPointType === "video")?.uri ?? null;
  return { eventId: r.id, meetLink: meet };
}

export async function deleteEvent(eventId: string): Promise<void> {
  try { await cal(`/calendars/primary/events/${encodeURIComponent(eventId)}?sendUpdates=none`, { method: "DELETE" }); }
  catch (e) { if (!(e instanceof GoogleError && /erro 410|erro 404/.test(e.message))) throw e; }
}
