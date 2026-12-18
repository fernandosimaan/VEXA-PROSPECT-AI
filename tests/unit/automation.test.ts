import { describe, expect, it } from "vitest";
import { headerValue, internalRequestSchema, keyMatches, secretConfigured, STORED_OPERATIONS } from "@/lib/automation/protocol";

const rid = "6f1c2a7e-3b4d-4e5f-8a9b-0c1d2e3f4a5b";
const cid = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

describe("segredo", () => {
  it("exige 32+ caracteres", () => {
    expect(secretConfigured(undefined)).toBe(false);
    expect(secretConfigured("curto")).toBe(false);
    expect(secretConfigured("x".repeat(32))).toBe(true);
  });
  it("compara exatamente", () => {
    const s = "a".repeat(40);
    expect(keyMatches(s, s)).toBe(true);
    expect(keyMatches(` ${s} `, s)).toBe(true);
    expect(keyMatches("a".repeat(39), s)).toBe(false);
    expect(keyMatches("b".repeat(40), s)).toBe(false);
    expect(keyMatches(null, s)).toBe(false);
  });
});

describe("payload", () => {
  const ok = (b: unknown) => internalRequestSchema.safeParse(b).success;
  it("operações válidas", () => {
    expect(ok({ request_id: rid, operation: "campaign.start", payload: { campaign_id: cid } })).toBe(true);
    expect(ok({ request_id: rid, operation: "audit.request", payload: { company_id: cid } })).toBe(true);
    expect(ok({ request_id: rid, operation: "audit.request", payload: { pending_limit: 5 } })).toBe(true);
    expect(ok({ request_id: rid, operation: "outreach.generate", payload: { min_score: 60, limit: 3 } })).toBe(true);
    expect(ok({ request_id: rid, operation: "execution.status", payload: { request_id: cid } })).toBe(true);
    expect(ok({ request_id: rid, operation: "request.complete", payload: { request_id: cid, ok: true, result: { a: 1 } } })).toBe(true);
    expect(ok({ request_id: rid, operation: "whatsapp.inbound", payload: { body: { token: "x", message: {} } } })).toBe(true);
    expect(ok({ request_id: rid, operation: "whatsapp.process", payload: { conversation_id: cid, message_id: "3EB0ABC" } })).toBe(true);
    expect(ok({ request_id: rid, operation: "whatsapp.outreach_tick" })).toBe(true);
    expect(ok({ request_id: rid, operation: "whatsapp.process", payload: { conversation_id: "x", message_id: "" } })).toBe(false);
  });
  it.each([
    ["sem request_id", { operation: "campaign.start", payload: { campaign_id: cid } }],
    ["request_id inválido", { request_id: "1", operation: "campaign.start", payload: { campaign_id: cid } }],
    ["operação desconhecida", { request_id: rid, operation: "drop.table", payload: {} }],
    ["lote acima de 10", { request_id: rid, operation: "audit.request", payload: { pending_limit: 50 } }],
    ["campos misturados", { request_id: rid, operation: "audit.request", payload: { company_id: cid, pending_limit: 2 } }],
    ["nota fora da faixa", { request_id: rid, operation: "outreach.generate", payload: { min_score: 150, limit: 2 } }],
    ["id com injeção", { request_id: rid, operation: "campaign.start", payload: { campaign_id: "x' or 1=1" } }],
  ])("recusa: %s", (_n, b) => expect(ok(b)).toBe(false));
  it("só operações que executam viram registro", () => {
    expect([...STORED_OPERATIONS].sort()).toEqual(["audit.request", "campaign.start", "outreach.generate"]);
  });
  it("cabeçalhos são cortados", () => {
    expect(headerValue("  wf  ")).toBe("wf");
    expect(headerValue("")).toBeNull();
    expect(headerValue("x".repeat(300))?.length).toBe(100);
  });
});
