"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { moveDealAction } from "@/lib/crm/pipeline-actions";
import { STAGES, STAGE_LABEL, formatDate, formatMoney, type Stage } from "@/lib/crm/pipeline";
import { cn } from "@/lib/utils";

export type BoardDeal = {
  id: string;
  stage: Stage;
  value: number | null;
  probability: number | null;
  expected_close_date: string | null;
  companyId: string;
  companyName: string;
  service: string | null;
  responsible: string | null;
  doNotContact: boolean;
};

export function PipelineBoard({ deals }: { deals: BoardDeal[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<Stage | null>(null);
  const [optimistic, applyMove] = useOptimistic(deals, (state, m: { id: string; stage: Stage }) =>
    state.map((d) => (d.id === m.id ? { ...d, stage: m.stage } : d)),
  );

  function move(id: string, stage: Stage) {
    const deal = optimistic.find((d) => d.id === id);
    if (!deal || deal.stage === stage) return;
    setError(null);
    if (stage === "lost") {
      router.push(`/pipeline/${id}?perdido=1`); // motivo da perda é obrigatório
      return;
    }
    startTransition(async () => {
      applyMove({ id, stage });
      const r = await moveDealAction(id, stage);
      if (!r.ok) setError(r.message ?? "Não foi possível mover.");
    });
  }

  return (
    <div>
      {error && <p role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <div className="flex gap-3 overflow-x-auto pb-4" aria-busy={pending}>
        {STAGES.map((s) => {
          const items = optimistic.filter((d) => d.stage === s.id);
          const total = items.reduce((acc, d) => acc + (d.value ?? 0), 0);
          return (
            <section
              key={s.id}
              aria-label={s.label}
              onDragOver={(e) => { e.preventDefault(); setOver(s.id); }}
              onDragLeave={() => setOver((o) => (o === s.id ? null : o))}
              onDrop={(e) => { e.preventDefault(); setOver(null); if (dragId) move(dragId, s.id); setDragId(null); }}
              className={cn(
                "flex w-64 shrink-0 flex-col rounded-xl border bg-surface/80 p-2 transition-colors",
                over === s.id ? "border-brand-400 bg-brand-50" : "border-line",
                s.id === "won" && "bg-emerald-50/60", s.id === "lost" && "bg-slate-100/80",
              )}
            >
              <header className="mb-2 px-1.5 pt-1">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-ink">{s.label}</h2>
                  <span className="rounded-full bg-white px-2 text-xs font-medium text-muted">{items.length}</span>
                </div>
                <p className="text-xs text-muted">{total > 0 ? formatMoney(total) : " "}</p>
              </header>
              <ul className="min-h-16 space-y-2">
                {items.map((d) => (
                  <li
                    key={d.id}
                    draggable
                    onDragStart={() => setDragId(d.id)}
                    onDragEnd={() => setDragId(null)}
                    className={cn("cursor-grab rounded-lg border border-line bg-white p-3 shadow-sm active:cursor-grabbing", dragId === d.id && "opacity-50")}
                  >
                    <Link href={`/pipeline/${d.id}`} className="block text-sm font-medium text-ink hover:text-brand-600">{d.companyName}</Link>
                    {d.service && <p className="truncate text-xs text-muted">{d.service}</p>}
                    <div className="mt-2 flex items-center justify-between text-xs">
                      <span className="font-medium text-ink">{formatMoney(d.value)}</span>
                      {d.probability !== null && <span className="text-muted">{d.probability}%</span>}
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-muted">
                      <span className="truncate">{d.responsible ?? "Sem responsável"}</span>
                      {d.expected_close_date && <span>{formatDate(d.expected_close_date)}</span>}
                    </div>
                    {d.doNotContact && <p className="mt-1 text-[11px] font-medium text-red-600">Não contatar</p>}
                    <label className="mt-2 block lg:hidden">
                      <span className="sr-only">Mover para</span>
                      <select
                        value={d.stage}
                        onChange={(e) => move(d.id, e.target.value as Stage)}
                        className="h-8 w-full rounded-md border border-line bg-white px-2 text-xs"
                      >
                        {STAGES.map((o) => <option key={o.id} value={o.id}>{o.id === d.stage ? `Etapa: ${STAGE_LABEL[o.id]}` : `Mover para: ${o.label}`}</option>)}
                      </select>
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
