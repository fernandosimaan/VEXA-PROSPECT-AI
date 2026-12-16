import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** Paginação por links (mantém os filtros da URL). */
export function Pagination({ basePath, params, page, total, pageSize }: {
  basePath: string; params: Record<string, string | undefined>; page: number; total: number; pageSize: number;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return <p className="text-xs text-muted">{total} {total === 1 ? "registro" : "registros"}</p>;
  const href = (p: number) => {
    const sp = new URLSearchParams();
    Object.entries({ ...params, page: p > 1 ? String(p) : undefined }).forEach(([k, v]) => v && sp.set(k, v));
    const qs = sp.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };
  const btn = "inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-white px-3 text-sm";
  return (
    <nav className="flex items-center justify-between gap-3" aria-label="Paginação">
      <p className="text-xs text-muted">Página {page} de {pages} · {total} registros</p>
      <div className="flex gap-2">
        {page > 1 ? <Link href={href(page - 1)} className={cn(btn, "hover:bg-brand-50")}><ChevronLeft className="size-4" />Anterior</Link>
          : <span className={cn(btn, "opacity-40")}><ChevronLeft className="size-4" />Anterior</span>}
        {page < pages ? <Link href={href(page + 1)} className={cn(btn, "hover:bg-brand-50")}>Próxima<ChevronRight className="size-4" /></Link>
          : <span className={cn(btn, "opacity-40")}>Próxima<ChevronRight className="size-4" /></span>}
      </div>
    </nav>
  );
}
