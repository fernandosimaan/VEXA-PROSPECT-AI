import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { MessageSquareText } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/user";
import { listOutreach, outreachCounts } from "@/lib/sdr/queries";
import { OUTREACH_STATUS } from "@/lib/sdr/sdr";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { OutreachItem } from "@/components/sdr/outreach-item";
import { PAGE_SIZE } from "@/lib/crm/validation";

export const metadata: Metadata = { title: "Abordagens" };

const TABS = [["draft", "Para aprovar"], ["approved", "Aprovadas (enviar)"], ["sent", "Enviadas"], ["rejected", "Descartadas"], ["all", "Todas"]] as const;

export default function AbordagensPage({ searchParams }: PageProps<"/abordagens">) {
  return (
    <>
      <PageHeader title="Abordagens" description="Rascunhos do SDR para revisar, aprovar e enviar. Nada sai sem aprovação humana." />
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}><Content searchParams={searchParams} /></Suspense>
    </>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/abordagens">["searchParams"] }) {
  await getCurrentUser();
  const sp = await searchParams;
  const raw = typeof sp.status === "string" ? sp.status : "draft";
  const status = TABS.some(([k]) => k === raw) ? raw : "draft";
  const page = Math.max(1, Math.min(10_000, Number.parseInt(typeof sp.page === "string" ? sp.page : "1", 10) || 1));
  const [{ rows, total }, counts] = await Promise.all([listOutreach(status, page), outreachCounts()]);

  return (
    <>
      <nav className="mb-4 flex flex-wrap gap-2" aria-label="Filtrar por status">
        {TABS.map(([k, label]) => (
          <Link key={k} href={k === "draft" ? "/abordagens" : `/abordagens?status=${k}`} aria-current={k === status ? "page" : undefined}
            className={`rounded-lg border px-3 py-1.5 text-sm ${k === status ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white text-ink hover:bg-brand-50"}`}>
            {label}{k !== "all" && ` (${counts[k as keyof typeof counts]})`}
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <EmptyState icon={MessageSquareText} title={status === "draft" ? "Nada para aprovar" : `Nenhuma abordagem ${status === "all" ? "" : OUTREACH_STATUS[status as keyof typeof OUTREACH_STATUS].toLowerCase()}`}
          description="Abra uma empresa analisada e clique em “Gerar abordagem”." />
      ) : (
        <div className="max-w-3xl space-y-4">
          {rows.map((m) => <OutreachItem key={m.id} m={m} phone={m.company?.phone_normalized ?? null} email={m.company?.email ?? null} showCompany />)}
          <Pagination basePath="/abordagens" page={page} total={total} pageSize={PAGE_SIZE} params={{ status: status === "draft" ? undefined : status }} />
        </div>
      )}
    </>
  );
}
