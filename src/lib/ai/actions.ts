"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getActionUser } from "@/lib/auth/user";
import { fieldErrors, type FormState } from "@/lib/auth/validation";
import { AiError } from "@/lib/ai/core";
import { runAi } from "@/lib/ai/router";
import { aiBudgetSchema, aiPingSchema } from "@/lib/ai/validation";

export async function saveAiBudgetAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getActionUser();
  if (!user) return { message: "Sua sessão expirou. Entre novamente." };
  if (user.role !== "admin") return { message: "Somente administradores alteram o orçamento de IA." };

  const values = { month_limit: String(fd.get("month_limit") ?? ""), day_limit: String(fd.get("day_limit") ?? "") };
  const parsed = aiBudgetSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const supabase = await createClient();
  const upsert = (period: "month" | "day", limit: number) =>
    supabase.from("ai_budgets").upsert({ scope: "global", campaign_id: null, period, limit_usd: limit, active: true }, { onConflict: "scope,campaign_id,period" });

  const m = await upsert("month", parsed.data.month_limit);
  const d = parsed.data.day_limit === null
    ? await supabase.from("ai_budgets").update({ active: false }).eq("scope", "global").eq("period", "day")
    : await upsert("day", parsed.data.day_limit);
  if (m.error || d.error) return { message: "Não foi possível salvar o orçamento.", values };

  revalidatePath("/configuracoes");
  return { ok: true, message: "Orçamento salvo." };
}

export async function testAiAction(_prev: FormState, _fd: FormData): Promise<FormState> {
  void _fd;
  const user = await getActionUser();
  if (!user) return { message: "Sua sessão expirou. Entre novamente." };
  if (user.role !== "admin") return { message: "Somente administradores testam a conexão." };

  try {
    const r = await runAi({
      task: "test",
      system: "Você é um verificador de conexão do CRM Vexa Prospect AI. Responda sempre em português do Brasil.",
      prompt: "Confirme que está funcionando: ok=true e uma frase curta.",
      schema: aiPingSchema,
      toolName: "confirmar_conexao",
      toolDescription: "Confirma que a conexão com a IA funciona.",
      maxTokens: 120,
    });
    revalidatePath("/configuracoes");
    return { ok: true, message: `Conectado (${r.model}). Resposta: “${r.data.message}” · custo estimado US$ ${r.cost.toFixed(6)}.` };
  } catch (err) {
    revalidatePath("/configuracoes");
    return { message: err instanceof AiError ? err.userMessage : "Falha inesperada ao testar a IA." };
  }
}
