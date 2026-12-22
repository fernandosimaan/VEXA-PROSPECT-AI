import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AnalyzeButton } from "@/components/auditor/analyze-button";
import { getLatestAnalysis } from "@/lib/auditor/queries";
import { scoreBand } from "@/lib/auditor/audit";
import { SITE_WEAK_BELOW } from "@/lib/auditor/site-quality";

const dt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
const label = "text-xs font-medium uppercase tracking-wide text-muted";

export async function AnalysisCard({ companyId, archived }: { companyId: string; archived: boolean }) {
  const { audit, score } = await getLatestAnalysis(companyId);
  const band = scoreBand(score?.score);
  const srcLabel = new Map((audit?.sources ?? []).map((s) => [s.id, s]));

  return (
    <Card>
      <CardHeader
        title="Análise de IA e nota do lead"
        description={audit ? `Versão ${audit.version} · ${dt.format(new Date(audit.created_at))} · confiança ${Math.round(Number(audit.confidence ?? 0) * 100)}%` : "Lê o cadastro e o site da empresa e recomenda serviços do catálogo."}
        action={score ? <div className="text-right"><p className="text-2xl font-bold text-ink">{score.score}</p><Badge tone={band.tone}>{band.label}</Badge></div> : undefined}
      />
      <CardBody className="space-y-5">
        {audit && (
          <>
            {audit.summary && <p className="text-sm text-ink">{audit.summary}</p>}

            {audit.site_score != null && (
              <div>
                <p className={label}>Nota do site</p>
                <p className="mt-1 text-sm text-ink">
                  {audit.site_score}/100{" "}
                  <Badge tone={audit.site_score < SITE_WEAK_BELOW ? "warning" : "success"}>{audit.site_score < SITE_WEAK_BELOW ? "Deixando a desejar" : "Bom nível"}</Badge>
                </p>
                {audit.site_score < SITE_WEAK_BELOW && audit.site_issues.length > 0 && (
                  <ul className="mt-1 list-disc pl-5 text-sm text-muted">{audit.site_issues.map((i) => <li key={i}>{i}</li>)}</ul>
                )}
              </div>
            )}

            {audit.opportunities.length > 0 && (
              <div>
                <p className={label}>Serviços recomendados</p>
                <ul className="mt-2 space-y-2">
                  {audit.opportunities.map((o, i) => (
                    <li key={i} className="rounded-lg border border-line p-3 text-sm">
                      <p className="font-medium text-ink">{o.service_name}{audit.recommended?.name === o.service_name && <Badge tone="success" className="ml-2">Principal</Badge>}</p>
                      <p className="mt-0.5 text-muted">{o.reason}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <p className={label}>Fatos observados</p>
                {audit.observed_facts.length === 0 ? <p className="mt-2 text-sm text-muted">Nenhum.</p> : (
                  <ul className="mt-2 space-y-1.5 text-sm">
                    {audit.observed_facts.map((f, i) => {
                      const s = srcLabel.get(f.source);
                      return (
                        <li key={i} className="text-ink">• {f.fact}{" "}
                          <span className="text-xs text-muted">({s?.url ? <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-brand-600">{f.source}</a> : f.source === "crm" ? "cadastro" : f.source})</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
              <div>
                <p className={label}>Hipóteses (não confirmadas)</p>
                {audit.hypotheses.length === 0 ? <p className="mt-2 text-sm text-muted">Nenhuma.</p> : (
                  <ul className="mt-2 space-y-1.5 text-sm">
                    {audit.hypotheses.map((h, i) => <li key={i} className="text-ink">• {h.hypothesis} <span className="text-xs text-muted">— base: {h.based_on}</span></li>)}
                  </ul>
                )}
              </div>
            </div>
          </>
        )}

        {score && (
          <div className="rounded-lg bg-slate-50 p-3">
            <p className={label}>Como a nota foi calculada</p>
            <p className="mt-1 text-sm text-ink">{score.justification}</p>
            <p className="mt-2 text-xs text-muted">Presença e contato (regras fixas): {score.deterministic_score}/100 · peso 40% — Aderência (IA): {score.ai_score}/100 · peso 60%</p>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {score.criteria.map((c) => <li key={c.key}><Badge tone={c.points === c.max ? "success" : c.points > 0 ? "warning" : "neutral"}>{c.label} {c.points}/{c.max}</Badge></li>)}
            </ul>
          </div>
        )}

        <AnalyzeButton id={companyId} analyzed={Boolean(audit)} disabled={archived} />
        <p className="text-xs text-muted">Custo típico: menos de 1 centavo de real por análise. Sem mudanças nos dados, a análise anterior é reaproveitada sem custo.</p>
      </CardBody>
    </Card>
  );
}
