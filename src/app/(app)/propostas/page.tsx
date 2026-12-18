import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FileText } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/user";
import { listProposals } from "@/lib/crm/pipeline-queries";
import { PROPOSAL_STATUS, PROPOSAL_TONE, formatDate, formatMoney, type ProposalStatus } from "@/lib/crm/pipeline";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Propostas" };

export default function PropostasPage({ searchParams }: PageProps<"/propostas">) {
  return (
    <>
      <PageHeader title="Propostas" description="Propostas comerciais. Para criar, abra a empresa e use “Nova proposta”." />
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}><Content searchParams={searchParams} /></Suspense>
    </>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/propostas">["searchParams"] }) {
  await getCurrentUser();
  const sp = await searchParams;
  const status = typeof sp.status === "string" && sp.status in PROPOSAL_STATUS ? (sp.status as ProposalStatus) : undefined;
  const rows = await listProposals(status);
  const total = rows.reduce((a, r) => a + Number(r.value), 0);
  return (
    <div className="space-y-4">
      <nav className="flex flex-wrap gap-2" aria-label="Filtros">
        {[["", "Todas"], ...Object.entries(PROPOSAL_STATUS)].map(([k, label]) => (
          <Link key={k} href={k ? `/propostas?status=${k}` : "/propostas"}
            className={cn("rounded-full border px-3 py-1.5 text-sm", (status ?? "") === k ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white text-ink hover:bg-brand-50")}>{label}</Link>
        ))}
      </nav>
      {rows.length === 0 ? <EmptyState icon={FileText} title="Nenhuma proposta" description="Registre propostas na página de cada empresa." /> : (
        <div className="overflow-hidden rounded-xl border border-line bg-white shadow-sm"><div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b border-line bg-surface text-left text-xs font-medium uppercase tracking-wide text-muted">
              <tr><th className="px-4 py-3">Empresa</th><th className="px-4 py-3">Serviço</th><th className="px-4 py-3">Valor</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Validade</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((p) => (
                <tr key={p.id} className="hover:bg-brand-50/40">
                  <td className="px-4 py-3"><Link href={`/propostas/${p.id}`} className="font-medium text-ink hover:text-brand-600">{p.company?.name}</Link></td>
                  <td className="px-4 py-3 text-muted">{p.service?.name ?? "—"}</td>
                  <td className="px-4 py-3 font-medium text-ink">{formatMoney(p.value)}</td>
                  <td className="px-4 py-3"><Badge tone={PROPOSAL_TONE[p.status as ProposalStatus] ?? "neutral"}>{PROPOSAL_STATUS[p.status as ProposalStatus] ?? p.status}</Badge>
                    {p.sent_at && <div className="mt-1 text-xs text-muted">Enviada em {formatDate(p.sent_at)}</div>}</td>
                  <td className="px-4 py-3 text-muted">{formatDate(p.valid_until)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="border-t border-line px-4 py-3 text-xs text-muted">{rows.length} propostas · total {formatMoney(total)}</div></div>
      )}
    </div>
  );
}
