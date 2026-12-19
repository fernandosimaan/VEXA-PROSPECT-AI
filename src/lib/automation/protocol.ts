import { timingSafeEqual } from "node:crypto";
import { z } from "zod";

// Protocolo da API interna (n8n → CRM). Puro e testado em tests/unit/automation.test.ts.

export const KEY_HEADER = "x-vexa-key";
export const WORKFLOW_HEADER = "x-vexa-workflow";
export const EXECUTION_HEADER = "x-vexa-execution";
export const MIN_SECRET_LENGTH = 32;

/** Segredo configurado e com tamanho mínimo (evita segredo fraco). */
export function secretConfigured(secret: string | undefined): secret is string {
  return Boolean(secret && secret.trim().length >= MIN_SECRET_LENGTH);
}

/** Comparação em tempo constante. */
export function keyMatches(provided: string | null, secret: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided.trim());
  const b = Buffer.from(secret.trim());
  return a.length === b.length && timingSafeEqual(a, b);
}

const uuid = z.uuid();
const limit = z.number().int().min(1).max(10);

export const internalRequestSchema = z.discriminatedUnion("operation", [
  z.object({ request_id: uuid, operation: z.literal("campaign.start"), payload: z.object({ campaign_id: uuid }) }),
  z.object({
    request_id: uuid, operation: z.literal("audit.request"),
    payload: z.union([
      z.object({ company_id: uuid, force: z.boolean().optional() }).strict(),
      z.object({ pending_limit: limit }).strict(),
    ]),
  }),
  z.object({
    request_id: uuid, operation: z.literal("outreach.generate"),
    payload: z.union([
      z.object({ company_id: uuid }).strict(),
      z.object({ min_score: z.number().int().min(0).max(100), limit }).strict(),
    ]),
  }),
  z.object({ request_id: uuid, operation: z.literal("execution.status"), payload: z.object({ request_id: uuid }) }),
  z.object({ request_id: uuid, operation: z.literal("whatsapp.inbound"), payload: z.object({ body: z.record(z.string(), z.unknown()) }) }),
  z.object({ request_id: uuid, operation: z.literal("whatsapp.process"), payload: z.object({ conversation_id: uuid, message_id: z.string().min(1).max(200) }) }),
  z.object({ request_id: uuid, operation: z.literal("whatsapp.outreach_tick"), payload: z.object({}).optional() }),
  z.object({ request_id: uuid, operation: z.literal("whatsapp.followup_tick"), payload: z.object({}).optional() }),
  z.object({ request_id: uuid, operation: z.literal("meetings.remind_tick"), payload: z.object({}).optional() }),
  z.object({
    request_id: uuid, operation: z.literal("request.complete"),
    payload: z.object({ request_id: uuid, ok: z.boolean(), result: z.record(z.string(), z.unknown()).optional(), error: z.string().max(500).optional() }),
  }),
]);
export type InternalRequest = z.infer<typeof internalRequestSchema>;

/** Operações que viram registro em automation_requests (idempotentes por request_id). */
export const STORED_OPERATIONS = new Set(["campaign.start", "audit.request", "outreach.generate"]);

export function headerValue(v: string | null, max = 100): string | null {
  const s = v?.trim();
  return s ? s.slice(0, max) : null;
}
