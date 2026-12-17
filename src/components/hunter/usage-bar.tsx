/** Uso mensal da Places API frente ao limite configurado. */
export function UsageBar({ used, limit }: { used: number; limit: number }) {
  const pct = Math.min(100, Math.round((used / limit) * 100));
  return (
    <div className="rounded-xl border border-line bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between text-sm"><span className="font-medium text-ink">Uso do Google Places neste mês</span>
        <span className="text-muted">{used} de {limit} requisições</span></div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-line"><div className={`h-full rounded-full ${pct >= 90 ? "bg-red-500" : pct >= 70 ? "bg-amber-500" : "bg-brand-500"}`} style={{ width: `${pct}%` }} /></div>
      <p className="mt-1.5 text-xs text-muted">Cada requisição traz até 20 empresas. Limite configurado abaixo da cota gratuita do Google.</p>
    </div>
  );
}
