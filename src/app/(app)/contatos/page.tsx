import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Users } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/user";
import { listContacts } from "@/lib/crm/queries";
import { PAGE_SIZE, parseListParams } from "@/lib/crm/validation";
import { EmptyState } from "@/components/ui/empty-state";
import { ListFilters } from "@/components/ui/list-filters";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Contatos" };

export default function ContatosPage({ searchParams }: PageProps<"/contatos">) {
  return (
    <>
      <PageHeader title="Contatos" description="Pessoas de contato de todas as empresas. Para adicionar, abra a empresa." />
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <ContactList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function ContactList({ searchParams }: { searchParams: PageProps<"/contatos">["searchParams"] }) {
  await getCurrentUser();
  const p = parseListParams(await searchParams);
  const { rows, total } = await listContacts(p);

  if (rows.length === 0) {
    return (
      <>
        <ListFilters basePath="/contatos" q={p.q} placeholder="Buscar por nome, e-mail ou cargo" archived={p.archived} />
        <EmptyState icon={Users} title={p.q || p.archived ? "Nenhum contato encontrado" : "Nenhum contato cadastrado"}
          description="Contatos são adicionados na página de cada empresa." action={<Link href="/empresas" className="text-sm font-medium text-brand-600">Ir para empresas</Link>} />
      </>
    );
  }

  return (
    <>
      <ListFilters basePath="/contatos" q={p.q} placeholder="Buscar por nome, e-mail ou cargo" archived={p.archived} />
      <div className="overflow-hidden rounded-xl border border-line bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b border-line bg-surface text-left text-xs font-medium uppercase tracking-wide text-muted">
              <tr><th className="px-4 py-3">Nome</th><th className="px-4 py-3">Empresa</th><th className="px-4 py-3">E-mail</th><th className="px-4 py-3">Telefone</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((c) => (
                <tr key={c.id} className="hover:bg-brand-50/40">
                  <td className="px-4 py-3">
                    <Link href={`/contatos/${c.id}/editar`} className="font-medium text-ink hover:text-brand-600">{c.name}</Link>
                    {c.position && <div className="text-xs text-muted">{c.position}</div>}
                  </td>
                  <td className="px-4 py-3"><Link href={`/empresas/${c.company.id}`} className="text-brand-600 hover:text-brand-700">{c.company.name}</Link></td>
                  <td className="px-4 py-3 text-muted">{c.email ?? "—"}</td>
                  <td className="px-4 py-3 text-muted">{c.phone ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="border-t border-line px-4 py-3">
          <Pagination basePath="/contatos" page={p.page} total={total} pageSize={PAGE_SIZE}
            params={{ q: p.q || undefined, arquivadas: p.archived ? "1" : undefined }} />
        </div>
      </div>
    </>
  );
}
