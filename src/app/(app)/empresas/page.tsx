import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Building2, Plus } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/user";
import { listCompanies } from "@/lib/crm/queries";
import { COMPANY_STATUS, COMPANY_STATUS_LABEL, COMPANY_STATUS_TONE, PAGE_SIZE, parseListParams } from "@/lib/crm/validation";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { ListFilters } from "@/components/ui/list-filters";
import { scoreBand } from "@/lib/auditor/audit";
import { PageHeader } from "@/components/ui/page-header";
import { BulkAnalyze } from "@/components/companies/bulk-analyze";
import { createClient } from "@/lib/supabase/server";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Empresas" };

const statusOptions = COMPANY_STATUS.map((s) => ({ value: s, label: COMPANY_STATUS_LABEL[s] }));

export default function EmpresasPage({ searchParams }: PageProps<"/empresas">) {
  return (
    <>
      <PageHeader
        title="Empresas"
        description="Empresas cadastradas manualmente ou encontradas pela prospecção."
        actions={
          <Link href="/empresas/nova" className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700">
            <Plus className="size-4" aria-hidden /> Nova empresa
          </Link>
        }
      />
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <CompanyList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function CompanyList({ searchParams }: { searchParams: PageProps<"/empresas">["searchParams"] }) {
  await getCurrentUser();
  const p = parseListParams(await searchParams);
  const { rows, total } = await listCompanies(p);
  const filtered = Boolean(p.q || p.status || p.archived);
  const { count: unscored } = await (await createClient()).from("companies").select("id", { count: "exact", head: true })
    .is("archived_at", null).eq("do_not_contact", false).is("scored_at", null);

  return (
    <>
      <div className="mb-4"><BulkAnalyze pending={unscored ?? 0} /></div>
      <ListFilters basePath="/empresas" q={p.q} placeholder="Buscar por nome, cidade, segmento ou site" status={p.status}
        statusOptions={statusOptions} archived={p.archived} sort={p.sort === "score" ? "nota" : ""}
        sortOptions={[{ value: "", label: "Mais recentes" }, { value: "nota", label: "Maior nota" }]} />
      {rows.length === 0 ? (
        <EmptyState icon={Building2}
          title={filtered ? "Nenhuma empresa encontrada" : "Nenhuma empresa cadastrada"}
          description={filtered ? "Ajuste os filtros ou limpe a busca." : "Cadastre a primeira empresa manualmente ou aguarde a prospecção automática (Etapa 7)."} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="border-b border-line bg-surface text-left text-xs font-medium uppercase tracking-wide text-muted">
                <tr><th className="px-4 py-3">Empresa</th><th className="px-4 py-3">Segmento</th><th className="px-4 py-3">Cidade</th><th className="px-4 py-3">Nota</th><th className="px-4 py-3">Status</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((c) => (
                  <tr key={c.id} className="hover:bg-brand-50/40">
                    <td className="px-4 py-3">
                      <Link href={`/empresas/${c.id}`} className="font-medium text-ink hover:text-brand-600">{c.name}</Link>
                      <div className="text-xs text-muted">{c.website_domain ?? c.phone ?? "—"}</div>
                    </td>
                    <td className="px-4 py-3 text-muted">{c.segment ?? "—"}</td>
                    <td className="px-4 py-3 text-muted">{c.city ? `${c.city}${c.state ? `/${c.state}` : ""}` : "—"}</td>
                    <td className="px-4 py-3">
                      {c.lead_score != null ? <Badge tone={scoreBand(c.lead_score).tone}>{c.lead_score}</Badge> : <span className="text-xs text-muted">—</span>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        <Badge tone={COMPANY_STATUS_TONE[c.status as keyof typeof COMPANY_STATUS_TONE] ?? "neutral"}>
                          {COMPANY_STATUS_LABEL[c.status as keyof typeof COMPANY_STATUS_LABEL] ?? c.status}
                        </Badge>
                        {c.do_not_contact && <Badge tone="danger">Não contatar</Badge>}
                        {c.archived_at && <Badge>Arquivada</Badge>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t border-line px-4 py-3">
            <Pagination basePath="/empresas" page={p.page} total={total} pageSize={PAGE_SIZE}
              params={{ q: p.q || undefined, status: p.status, arquivadas: p.archived ? "1" : undefined, ordem: p.sort === "score" ? "nota" : undefined }} />
          </div>
        </div>
      )}
    </>
  );
}
