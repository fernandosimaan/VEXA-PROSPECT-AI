import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth/user";
import { formatMoney } from "@/lib/crm/pipeline";
import { getReport } from "@/lib/reports/queries";
import { PERIODS, funnelRows, parsePeriod, pct, type PeriodKey } from "@/lib/reports/rules";
import { AI_TASK_LABEL } from "@/lib/ai/validation";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Relatórios" };

const usd = (n: number, d = 2) => `US$ ${Number(n ?? 0).toFixed(d)}`;
const fmtPct = (v: number | null) => (v === null ? "—" : `${v.toLocaleString("pt-BR")}%`);
const monthLabel = (m: string) =>
  new Intl.DateTimeFormat("pt-BR", { month: "short", year: "2-digit", timeZone: "UTC" }).format(new Date(`${m}-01T12:00:00Z`));

export default function RelatoriosPage({ searchParams }: PageProps<"/relatorios">) {
  return (
    <>
      <PageHeader title="Relatórios" description="Funil de prospecção, desempenho comercial, campanhas e custo de IA — calculados com os dados reais do CRM." />
      <Suspense fallback={<Skeleton className="h-[32rem] w-full rounded-xl" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-line bg-white p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 text-2xl font-bold text-ink">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </div>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/relatorios">["searchParams"] }) {
  await getCurrentUser();
  const sp = await searchParams;
  const period = parsePeriod(sp.periodo);
  const r = await getReport(period.from);
  const rows = funnelRows(r.funnel);
  const top = Math.max(1, rows[0].value);
  const maxMonth = Math.max(0.000001, ...r.ai_monthly.map((m) => Number(m.cost)));

  return (
    <div className="space-y-6">
      <nav className="flex flex-wrap gap-2" aria-label="Período">
        {(Object.keys(PERIODS) as PeriodKey[]).map((k) => (
          <Link
            key={k}
            href={k === "90d" ? "/relatorios" : `/relatorios?periodo=${k}`}
            aria-current={k === period.key ? "page" : undefined}
            className={`rounded-lg border px-3 py-1.5 text-sm ${k === period.key ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white text-ink hover:bg-brand-50"}`}
          >
            {PERIODS[k].label}
          </Link>
        ))}
      </nav>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label="Receita fechada" value={formatMoney(r.sales.revenue)} hint={`${r.sales.won} ganha(s) no período`} />
        <Kpi label="Taxa de ganho" value={fmtPct(r.sales.win_rate)} hint={`${r.sales.won} ganhas · ${r.sales.lost} perdidas`} />
        <Kpi
          label="Ticket médio"
          value={r.sales.avg_ticket === null ? "—" : formatMoney(r.sales.avg_ticket)}
          hint={r.sales.avg_cycle_days === null ? "Ciclo médio: —" : `Ciclo médio: ${Number(r.sales.avg_cycle_days).toLocaleString("pt-BR")} dias`}
        />
        <Kpi label="Pipeline aberto" value={formatMoney(r.pipeline_open.value)} hint={`${r.pipeline_open.count} oportunidade(s) em andamento`} />
      </div>

      <Card className="min-w-0">
        <CardHeader title="Funil de prospecção" description="Empresas cadastradas no período e até onde chegaram. % = conversão da etapa anterior." />
        <CardBody>
          <ul className="space-y-2.5">
            {rows.map((row) => (
              <li key={row.key} className="grid grid-cols-[minmax(0,10rem)_1fr_3.5rem] items-center gap-3 text-sm sm:grid-cols-[14rem_1fr_5rem]">
                <span className="truncate text-ink">{row.label}</span>
                <div className="h-6 overflow-hidden rounded-md bg-slate-100">
                  <div
                    className="flex h-full items-center rounded-md bg-brand-500 px-2 text-xs font-medium text-white"
                    style={{ width: `${row.value ? Math.max(6, (row.value / top) * 100) : 0}%` }}
                  >
                    {row.value > 0 && row.value}
                  </div>
                </div>
                <span className="text-right text-xs text-muted">{row.value === 0 ? "0" : fmtPct(row.fromPrev ?? 100)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">
            Quente = nota ≥ 70. Respondeu = mensagem recebida ou oportunidade que chegou em “Respondeu” ou além. Do topo ao fechamento:{" "}
            {fmtPct(pct(r.funnel.won, r.funnel.found))}.
          </p>
        </CardBody>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader title="Desempenho comercial" description="Oportunidades fechadas no período." />
          <CardBody className="space-y-4 text-sm">
            <p className="text-ink">
              Propostas enviadas: <b>{r.proposals.sent}</b> · aceitas: <b>{r.proposals.accepted}</b> ({fmtPct(pct(r.proposals.accepted, r.proposals.sent))}) ·
              valor aceito: <b>{formatMoney(r.proposals.accepted_value)}</b>
            </p>
            {r.by_user.length > 0 && (
              <table className="w-full text-left">
                <thead className="text-xs text-muted">
                  <tr>
                    <th className="py-1 font-medium">Responsável</th>
                    <th className="font-medium">Ganhas</th>
                    <th className="font-medium">Perdidas</th>
                    <th className="text-right font-medium">Receita</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {r.by_user.map((u) => (
                    <tr key={u.name}>
                      <td className="py-1.5">{u.name}</td>
                      <td>{u.won}</td>
                      <td>{u.lost}</td>
                      <td className="text-right">{formatMoney(u.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted">Motivos de perda</p>
              {r.lost_reasons.length === 0 ? (
                <p className="mt-1 text-muted">Nenhuma perda no período.</p>
              ) : (
                <ul className="mt-1 space-y-1">
                  {r.lost_reasons.map((l) => (
                    <li key={l.reason} className="flex justify-between">
                      <span>{l.reason}</span>
                      <span className="text-muted">{l.n}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </CardBody>
        </Card>

        <Card className="min-w-0">
          <CardHeader
            title="Custo de IA"
            description={`No período: ${usd(r.ai.cost, 4)} em ${r.ai.calls} chamada(s)${r.ai.errors ? ` · ${r.ai.errors} com erro` : ""}.`}
          />
          <CardBody className="space-y-4 text-sm">
            <ul className="space-y-1">
              {Object.entries(r.ai.by_task).map(([k, v]) => (
                <li key={k} className="flex justify-between">
                  <span>{AI_TASK_LABEL[k] ?? k}</span>
                  <span className="text-muted">{usd(v, 4)}</span>
                </li>
              ))}
              {Object.keys(r.ai.by_task).length === 0 && <li className="text-muted">Sem chamadas no período.</li>}
            </ul>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted">Últimos 6 meses</p>
              <div className="mt-2 flex h-28 items-end gap-2">
                {r.ai_monthly.map((m) => (
                  <div key={m.month} className="flex flex-1 flex-col items-center gap-1">
                    <span className="text-[10px] text-muted">{usd(Number(m.cost), 2)}</span>
                    <div className="w-full rounded-t bg-brand-500" style={{ height: `${Math.max(4, (Number(m.cost) / maxMonth) * 70)}px` }} />
                    <span className="text-[10px] text-muted">{monthLabel(m.month)}</span>
                  </div>
                ))}
                {r.ai_monthly.length === 0 && <p className="text-muted">Sem dados.</p>}
              </div>
            </div>
            <p className="text-xs text-muted">Valores estimados pelos tokens de cada chamada (preço oficial). Limite mensal em Configurações.</p>
          </CardBody>
        </Card>
      </div>

      <Card className="min-w-0">
        <CardHeader title="Campanhas" description="Resultado de cada campanha do Hunter (empresas trazidas por ela)." />
        <CardBody>
          {r.campaigns.length === 0 ? (
            <p className="text-sm text-muted">Nenhuma campanha no período.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-muted">
                  <tr>
                    {["Campanha", "Encontradas", "Analisadas", "Nota média", "Quentes", "Abordadas", "Responderam", "Fechadas"].map((h) => (
                      <th key={h} className="py-2 pr-3 font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {r.campaigns.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2 pr-3">
                        <Link href={`/campanhas/${c.id}`} className="font-medium text-ink hover:text-brand-600">{c.name}</Link>
                      </td>
                      <td className="pr-3">{c.found}</td>
                      <td className="pr-3">{c.analyzed}</td>
                      <td className="pr-3">{c.avg_score === null ? "—" : Number(c.avg_score).toLocaleString("pt-BR")}</td>
                      <td className="pr-3">{c.hot}</td>
                      <td className="pr-3">{c.approached}</td>
                      <td className="pr-3">{c.replied}</td>
                      <td>{c.won}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
