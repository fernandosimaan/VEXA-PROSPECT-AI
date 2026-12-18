import "server-only";
import { createClient } from "@/lib/supabase/server";
import { aiConfigured, loadBudget } from "@/lib/ai/router";
import { modelFor } from "@/lib/ai/core";

export async function getAiOverview() {
  const supabase = await createClient();
  const [budget, logs, monthRow] = await Promise.all([
    loadBudget(),
    supabase.from("ai_logs")
      .select("id, created_at, task_type, model, tokens_input, tokens_output, estimated_cost, status, error_message, execution_time_ms")
      .order("created_at", { ascending: false }).limit(15),
    supabase.from("ai_budgets").select("limit_usd").eq("scope", "global").eq("period", "month").eq("active", true).maybeSingle(),
  ]);
  return {
    configured: aiConfigured(),
    budget,
    monthLimitIsDefault: !monthRow.data,
    logs: logs.data ?? [],
    models: { audit: modelFor("audit", process.env), lead_score: modelFor("lead_score", process.env), sdr_draft: modelFor("sdr_draft", process.env) },
  };
}
