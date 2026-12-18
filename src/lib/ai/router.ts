import "server-only";
import type { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

type Db = SupabaseClient<Database>;
import { positiveNumber, runAiCore, type AiCall, type AiProvider, type AiResult, type Budget, type ProviderId } from "@/lib/ai/core";
import { createAnthropicProvider } from "@/lib/ai/providers/anthropic";
import { createGeminiProvider } from "@/lib/ai/providers/gemini";

/** Limite mensal padrão (USD) quando nenhum orçamento foi definido em Configurações. */
export const defaultMonthlyBudget = () => positiveNumber(process.env.AI_MONTHLY_BUDGET_USD, 5);

function providerById(id: ProviderId): AiProvider | null {
  if (id === "anthropic") return createAnthropicProvider();
  if (id === "google") return createGeminiProvider();
  return null; // OpenAI: contrato pronto, implementação quando for habilitado
}

export function aiConfigured(): boolean {
  return createAnthropicProvider().configured();
}

/** Orçamento vigente: linhas globais de ai_budgets (mês/dia) + gasto registrado em ai_logs. */
export async function loadBudget(client?: Db): Promise<Budget> {
  const supabase = client ?? (await createClient());
  const [budgets, month, day] = await Promise.all([
    supabase.from("ai_budgets").select("period, limit_usd").eq("scope", "global").eq("active", true),
    supabase.rpc("ai_spend", { p_period: "month" }),
    supabase.rpc("ai_spend", { p_period: "day" }),
  ]);
  if (budgets.error || month.error || day.error) throw new Error("Não foi possível ler o orçamento de IA.");
  const limit = (p: string) => budgets.data.find((b) => b.period === p)?.limit_usd;
  const m = limit("month");
  const d = limit("day");
  return {
    monthLimit: m != null ? Number(m) : defaultMonthlyBudget(),
    dayLimit: d != null ? Number(d) : null,
    spentMonth: Number(month.data ?? 0),
    spentDay: Number(day.data ?? 0),
  };
}

/**
 * Ponto único de chamada de IA no servidor. Sem `client`: sessão do usuário (já validado por getActionUser()).
 * Com `client` (service role da API interna): registra sem autor (automação).
 */
export async function runAi<T extends z.ZodType>(call: AiCall<T>, client?: Db): Promise<AiResult<z.infer<T>>> {
  const supabase = client ?? (await createClient());
  return runAiCore(
    {
      provider: providerById,
      env: process.env,
      loadBudget: () => loadBudget(supabase),
      log: async (entry) => {
        const { data, error } = await supabase.from("ai_logs").insert(entry).select("id").single();
        if (error) console.error("[ai] falha ao registrar ai_logs:", error.message);
        return data?.id ?? null;
      },
    },
    call,
  );
}
