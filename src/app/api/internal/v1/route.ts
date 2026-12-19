import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { adminConfigured, createAdminClient } from "@/lib/supabase/admin";
import { EXECUTION_HEADER, KEY_HEADER, STORED_OPERATIONS, WORKFLOW_HEADER, headerValue, internalRequestSchema, keyMatches, secretConfigured } from "@/lib/automation/protocol";
import { executeOperation } from "@/lib/automation/execute";
import { handleInbound, followupTick, meetingReminderTick, outreachTick, processConversation } from "@/lib/bot/engine";

// API interna chamada pelo n8n. Autenticação por segredo compartilhado (header), payload validado,
// idempotência por request_id e registro em automation_requests / automation_logs.

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const MAX_BODY = 300_000; // webhook do WhatsApp pode trazer miniaturas de mídia

export async function POST(req: NextRequest) {
  const secret = process.env.N8N_WEBHOOK_SECRET;
  if (!secretConfigured(secret)) return json({ error: "integration_not_configured" }, 503);
  if (!keyMatches(req.headers.get(KEY_HEADER), secret)) return json({ error: "unauthorized" }, 401);

  const raw = await req.text();
  if (raw.length > MAX_BODY) return json({ error: "payload_too_large" }, 413);
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return json({ error: "invalid_json" }, 400); }
  const parsed = internalRequestSchema.safeParse(body);
  if (!parsed.success) return json({ error: "invalid_payload", issues: parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.message}`) }, 400);
  if (!adminConfigured()) return json({ error: "service_role_not_configured" }, 503);

  const r = parsed.data;
  const db = createAdminClient();
  const workflow = headerValue(req.headers.get(WORKFLOW_HEADER)) ?? "n8n";
  const execution = headerValue(req.headers.get(EXECUTION_HEADER));

  // Consulta de uma solicitação
  if (r.operation === "execution.status") {
    const { data } = await db.from("automation_requests").select("id, operation, status, result, error_message, requested_at, finished_at")
      .eq("idempotency_key", r.payload.request_id).maybeSingle();
    return data ? json({ request: data }) : json({ error: "not_found" }, 404);
  }

  // Retorno do n8n para uma solicitação feita pelo CRM (teste de integração)
  if (r.operation === "request.complete") {
    const { data, error } = await db.from("automation_requests")
      .update({ status: r.payload.ok ? "done" : "error", result: (r.payload.result ?? {}) as never, error_message: r.payload.error ?? null, finished_at: new Date().toISOString() })
      .eq("idempotency_key", r.payload.request_id).in("status", ["pending", "running"]).select("id").maybeSingle();
    if (error) return json({ error: "database_error", detail: error.message.slice(0, 200) }, 500);
    if (!data) return json({ error: "not_found_or_finished" }, 404);
    await db.from("automation_logs").insert({ workflow_name: workflow, execution_id: execution, request_id: data.id, status: r.payload.ok ? "success" : "error", error_message: r.payload.error ?? null, finished_at: new Date().toISOString() });
    revalidatePath("/automacoes");
    return json({ ok: true });
  }

  // Bot de WhatsApp (alto volume: não vira automation_request; idempotência pelo id da mensagem / reserva de horário)
  if (r.operation === "whatsapp.inbound") {
    const out = await handleInbound(db, r.payload.body);
    if (out.status === "unauthorized") return json({ error: "instance_token_mismatch" }, 401);
    return json(out);
  }
  if (r.operation === "whatsapp.process") {
    const out = await processConversation(db, r.payload.conversation_id, r.payload.message_id);
    revalidatePath("/bot");
    return json(out);
  }
  if (r.operation === "meetings.remind_tick") {
    const out = await meetingReminderTick(db);
    if (out.sent) revalidatePath("/agenda");
    return json(out);
  }
  if (r.operation === "whatsapp.followup_tick") {
    const out = await followupTick(db);
    if (out.status === "sent" || out.closed) revalidatePath("/bot");
    return json(out);
  }
  if (r.operation === "whatsapp.outreach_tick") {
    const out = await outreachTick(db);
    if (out.status === "sent" || out.status === "paused") for (const p of ["/bot", "/abordagens", "/pipeline"]) revalidatePath(p);
    return json(out);
  }

  if (!STORED_OPERATIONS.has(r.operation)) return json({ error: "unsupported_operation" }, 400);

  // Idempotência: o mesmo request_id nunca executa duas vezes
  const startedAt = new Date().toISOString();
  const { data: created, error: insErr } = await db.from("automation_requests")
    .insert({ operation: r.operation, idempotency_key: r.request_id, payload: r.payload as never, status: "running", started_at: startedAt })
    .select("id").single();
  if (insErr) {
    if (insErr.code === "23505") {
      const { data: prev } = await db.from("automation_requests").select("status, result, error_message").eq("idempotency_key", r.request_id).maybeSingle();
      return json({ request_id: r.request_id, duplicate: true, ...prev });
    }
    return json({ error: "could_not_register" }, 500);
  }
  await db.from("automation_logs").insert({ workflow_name: workflow, execution_id: execution, request_id: created.id, status: "started", payload: r.payload as never, started_at: startedAt });

  let out;
  try {
    out = await executeOperation(db, r);
  } catch (e) {
    out = { ok: false, result: {}, error: e instanceof Error ? e.message.slice(0, 300) : "erro inesperado" };
  }
  const finishedAt = new Date().toISOString();
  await db.from("automation_requests").update({ status: out.ok ? "done" : "error", result: out.result as never, error_message: out.error ?? null, finished_at: finishedAt }).eq("id", created.id);
  await db.from("automation_logs").insert({ workflow_name: workflow, execution_id: execution, request_id: created.id, status: out.ok ? "success" : "error", error_message: out.error ?? null, started_at: startedAt, finished_at: finishedAt });

  for (const p of ["/automacoes", "/empresas", "/abordagens", "/campanhas", "/pipeline", "/"]) revalidatePath(p);
  return json({ request_id: r.request_id, status: out.ok ? "done" : "error", result: out.result, error: out.error ?? null });
}
