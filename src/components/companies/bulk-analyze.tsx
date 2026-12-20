"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { analyzeUnscoredBatchAction, type BulkItem } from "@/lib/auditor/actions";

/** Botão "Analisar com IA": dá nota a todas as empresas sem nota, de 3 em 3, com progresso e opção de parar. */
export function BulkAnalyze({ pending }: { pending: number }) {
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState<BulkItem[]>([]);
  const [left, setLeft] = useState(pending);
  const [note, setNote] = useState<string | null>(null);
  const stop = useRef(false);

  async function run() {
    if (!confirm(`Analisar ${pending} empresa(s) sem nota com a IA? Custo estimado: cerca de US$ ${(pending * 0.0015).toFixed(2)} (limite mensal de IA continua valendo).`)) return;
    stop.current = false; setRunning(true); setNote(null); setDone([]);
    const tried: string[] = [];
    for (;;) {
      const r = await analyzeUnscoredBatchAction(tried);
      if (r.error) { setNote(r.error); break; }
      tried.push(...r.items.map((i) => i.id));
      setDone((d) => [...d, ...r.items]);
      setLeft(r.remaining);
      if (r.stopped) { setNote(`Parado: ${r.stopped}`); break; }
      if (!r.items.length || r.remaining === 0 || stop.current) break;
    }
    setRunning(false);
    router.refresh();
  }

  const ok = done.filter((i) => i.ok);
  const failed = done.filter((i) => !i.ok);
  if (pending === 0 && !done.length) return <p className="text-sm text-muted">Todas as empresas ativas já têm nota.</p>;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-white p-3 text-sm">
      {!running ? (
        <button type="button" onClick={run} disabled={pending === 0}
          className="inline-flex h-9 items-center gap-2 rounded-lg bg-brand-600 px-3 font-medium text-white hover:bg-brand-700 disabled:opacity-60">
          <Sparkles className="size-4" aria-hidden /> Analisar com IA ({pending} sem nota)
        </button>
      ) : (
        <button type="button" onClick={() => { stop.current = true; }} className="h-9 rounded-lg border border-line px-3 text-ink hover:bg-brand-50">Parar depois deste lote</button>
      )}
      {(running || done.length > 0) && (
        <span className="text-muted">
          {running ? "Analisando… " : "Concluído: "}{ok.length} com nota{failed.length ? `, ${failed.length} falharam (tente de novo depois)` : ""}{running ? ` · faltam ${left}` : ""}
          {ok.length > 0 && ` · média ${Math.round(ok.reduce((s, i) => s + (i.score ?? 0), 0) / ok.length)}`}
        </span>
      )}
      {note && <span className="text-red-600">{note}</span>}
    </div>
  );
}
