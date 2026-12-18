import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AiBudgetForm, AiTestButton } from "@/components/ai/ai-forms";
import { getAiOverview } from "@/lib/ai/queries";
import { AI_TASK_LABEL } from "@/lib/ai/validation";

const usd = (n: number, d = 2) => `US$ ${n.toFixed(d)}`;
const dt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export async function AiSettings() {
  const o = await getAiOverview();
  const pct = Math.min(100, Math.round((o.budget.spentMonth / o.budget.monthLimit) * 100));
  return (
    <Card className="min-w-0 max-w-2xl">
      <CardHeader title="Inteligência artificial"
        description="Provedor Claude (Anthropic). A chave fica só no servidor; aqui você controla quanto pode ser gasto."
        action={<Badge tone={o.configured ? "success" : "neutral"}>{o.configured ? "Chave configurada" : "Sem chave"}</Badge>} />
      <CardBody className="space-y-6">
        <div>
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium text-ink">Gasto neste mês</span>
            <span className="text-muted">{usd(o.budget.spentMonth, 4)} de {usd(o.budget.monthLimit)}{o.monthLimitIsDefault && " (padrão)"}</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-line">
            <div className={`h-full rounded-full ${pct >= 90 ? "bg-red-500" : pct >= 70 ? "bg-amber-500" : "bg-brand-500"}`} style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-1.5 text-xs text-muted">
            Hoje: {usd(o.budget.spentDay, 4)}{o.budget.dayLimit !== null && ` de ${usd(o.budget.dayLimit)}`}. Ao atingir o limite, novas análises são bloqueadas antes de chamar a IA.
          </p>
        </div>

        <AiBudgetForm month={o.budget.monthLimit} day={o.budget.dayLimit} />

        <div className="border-t border-line pt-5">
          <p className="mb-3 text-xs text-muted">
            Modelos: Auditor <code>{o.models.audit}</code> · Lead Scoring <code>{o.models.lead_score}</code> · SDR <code>{o.models.sdr_draft}</code>
          </p>
          <AiTestButton disabled={!o.configured} />
          {!o.configured && <p className="mt-2 text-xs text-muted">Defina <code>ANTHROPIC_API_KEY</code> no arquivo <code>deploy/.env</code> do servidor e rode <code>atualizar.sh</code>.</p>}
        </div>

        <div className="border-t border-line pt-5">
          <h3 className="mb-2 text-sm font-semibold text-ink">Últimas chamadas</h3>
          {o.logs.length === 0 ? (
            <p className="text-sm text-muted">Nenhuma chamada de IA ainda.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-muted"><tr><th className="py-1.5 pr-3 font-medium">Quando</th><th className="pr-3 font-medium">Tarefa</th><th className="pr-3 font-medium">Tokens</th><th className="pr-3 font-medium">Custo</th><th className="font-medium">Status</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {o.logs.map((l) => (
                    <tr key={l.id} title={l.error_message ?? `${l.model} · ${l.execution_time_ms ?? 0} ms`}>
                      <td className="whitespace-nowrap py-1.5 pr-3">{dt.format(new Date(l.created_at))}</td>
                      <td className="pr-3">{AI_TASK_LABEL[l.task_type] ?? l.task_type}</td>
                      <td className="whitespace-nowrap pr-3">{l.tokens_input} / {l.tokens_output}</td>
                      <td className="whitespace-nowrap pr-3">{usd(Number(l.estimated_cost), 5)}</td>
                      <td><Badge tone={l.status === "success" ? "success" : "danger"}>{l.status === "success" ? "OK" : "Erro"}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </CardBody>
    </Card>
  );
}
