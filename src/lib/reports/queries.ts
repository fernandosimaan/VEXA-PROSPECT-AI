import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Funnel, Suggestion } from "@/lib/reports/rules";

export async function getSuggestions(): Promise<Suggestion[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("followup_suggestions");
  if (error) throw new Error("Falha ao calcular sugestões de follow-up.");
  return (data ?? []) as Suggestion[];
}

export type Report = {
  funnel: Funnel;
  sales: { won: number; lost: number; revenue: number; avg_ticket: number | null; avg_cycle_days: number | null; win_rate: number | null };
  lost_reasons: { reason: string; n: number }[];
  by_user: { name: string; won: number; lost: number; revenue: number }[];
  proposals: { sent: number; accepted: number; accepted_value: number };
  pipeline_open: { count: number; value: number };
  ai: { cost: number; calls: number; errors: number; by_task: Record<string, number> };
  ai_monthly: { month: string; cost: number; calls: number }[];
  campaigns: { id: string; name: string; found: number; analyzed: number; avg_score: number | null; hot: number; approached: number; replied: number; won: number }[];
};

export async function getReport(from: Date): Promise<Report> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("report_overview", { p_from: from.toISOString() });
  if (error || !data) throw new Error("Falha ao gerar o relatório.");
  return data as unknown as Report;
}
