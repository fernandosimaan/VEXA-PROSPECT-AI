"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getActionUser } from "@/lib/auth/user";
import type { FormState } from "@/lib/auth/validation";
import { KEY_HEADER, secretConfigured } from "@/lib/automation/protocol";

/** Teste ponta a ponta: CRM registra → chama o n8n → n8n responde em /api/internal/v1 (request.complete). */
export async function testN8nAction(_p: FormState, _fd: FormData): Promise<FormState> {
  void _fd;
  const user = await getActionUser();
  if (!user) return { message: "Sua sessão expirou. Entre novamente." };
  if (user.role !== "admin") return { message: "Somente administradores." };
  const secret = process.env.N8N_WEBHOOK_SECRET;
  const url = process.env.N8N_WEBHOOK_URL?.trim();
  if (!secretConfigured(secret) || !url) return { message: "Configure N8N_WEBHOOK_SECRET (32+ caracteres) e N8N_WEBHOOK_URL no servidor." };
  if (!/^https:\/\//.test(url)) return { message: "N8N_WEBHOOK_URL precisa começar com https://." };

  const supabase = await createClient();
  const requestId = randomUUID();
  const { error } = await supabase.from("automation_requests").insert({
    operation: "integration.test", idempotency_key: requestId, payload: { requested_by: user.id }, requested_by: user.id,
  });
  if (error) return { message: "Não foi possível registrar a solicitação." };

  let status = 0;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", [KEY_HEADER]: secret },
      body: JSON.stringify({ request_id: requestId, operation: "integration.test", requested_at: new Date().toISOString() }),
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
    status = res.status;
  } catch {
    revalidatePath("/automacoes");
    return { message: "O n8n não respondeu (rede ou URL). A solicitação ficou pendente." };
  }
  revalidatePath("/automacoes");
  if (status === 401 || status === 403) return { message: "O n8n recusou a chave (confira a credencial do webhook)." };
  if (status === 404) return { message: "Webhook não encontrado no n8n (o workflow está ativo? a URL está certa?)." };
  if (status >= 400) return { message: `O n8n respondeu com erro HTTP ${status}.` };
  return { ok: true, message: "Enviado ao n8n. Em alguns segundos a solicitação deve aparecer como “Concluída” abaixo (recarregue a página)." };
}
