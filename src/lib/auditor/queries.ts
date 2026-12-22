import "server-only";
import { createClient } from "@/lib/supabase/server";

type Fact = { fact: string; source: string };
type Hyp = { hypothesis: string; based_on: string };
type Opp = { service_id: string; service_name: string; reason: string };
type Src = { id: string; label: string; url?: string; read_at: string };
type Crit = { key: string; label: string; points: number; max: number };

/** Última análise e última nota da empresa (ou nulos). */
export async function getLatestAnalysis(companyId: string) {
  const supabase = await createClient();
  const [audit, score] = await Promise.all([
    supabase.from("audits")
      .select("id, version, summary, observed_facts, hypotheses, opportunities, confidence, sources, created_at, site_score, site_issues, recommended:services!audits_recommended_service_id_fkey(name)")
      .eq("company_id", companyId).order("version", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("lead_scores").select("score, deterministic_score, ai_score, criteria, justification, created_at")
      .eq("company_id", companyId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const a = audit.data;
  const s = score.data;
  return {
    audit: a ? {
      ...a,
      observed_facts: (a.observed_facts ?? []) as Fact[],
      hypotheses: (a.hypotheses ?? []) as Hyp[],
      opportunities: (a.opportunities ?? []) as Opp[],
      sources: (a.sources ?? []) as Src[],
    } : null,
    score: s ? { ...s, criteria: ((s.criteria as { deterministic?: Crit[] } | null)?.deterministic ?? []) as Crit[] } : null,
  };
}
