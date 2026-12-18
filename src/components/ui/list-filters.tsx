import Link from "next/link";
import { Search } from "lucide-react";

/** Filtros por GET (funcionam sem JavaScript; a URL guarda o estado). */
export function ListFilters({ basePath, q, placeholder, status, statusOptions, archived, sort, sortOptions }: {
  basePath: string; q: string; placeholder: string; status?: string;
  statusOptions?: { value: string; label: string }[]; archived: boolean;
  sort?: string; sortOptions?: { value: string; label: string }[];
}) {
  const input = "h-10 rounded-lg border border-line bg-white px-3 text-sm text-ink shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30";
  const active = Boolean(q || status || archived);
  return (
    <form method="get" action={basePath} className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
        <input type="search" name="q" defaultValue={q} placeholder={placeholder} aria-label="Buscar" className={`${input} w-full pl-9`} />
      </div>
      {statusOptions && (
        <select name="status" defaultValue={status ?? ""} aria-label="Status" className={input}>
          <option value="">Todos os status</option>
          {statusOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      )}
      {sortOptions && (
        <select name="ordem" defaultValue={sort ?? ""} aria-label="Ordenar" className={input}>
          {sortOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      )}
      <label className="flex h-10 items-center gap-2 rounded-lg border border-line bg-white px-3 text-sm text-ink">
        <input type="checkbox" name="arquivadas" value="1" defaultChecked={archived} className="accent-brand-600" />
        Arquivados
      </label>
      <button type="submit" className="h-10 rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700">Filtrar</button>
      {active && <Link href={basePath} className="text-center text-sm text-muted hover:text-ink">Limpar</Link>}
    </form>
  );
}
