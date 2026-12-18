import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import { KanbanSquare } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/user";
import { listBoardDeals } from "@/lib/crm/pipeline-queries";
import type { Stage } from "@/lib/crm/pipeline";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { PipelineBoard } from "@/components/pipeline/board";

export const metadata: Metadata = { title: "Pipeline" };

export default function PipelinePage() {
  return (
    <>
      <PageHeader title="Pipeline" description="Arraste os cards entre as etapas (no celular, use “Mover para”)."
        actions={<Link href="/pipeline/nova" className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700"><Plus className="size-4" aria-hidden /> Nova oportunidade</Link>} />
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}><Board /></Suspense>
    </>
  );
}

async function Board() {
  await getCurrentUser();
  const rows = await listBoardDeals();
  if (rows.length === 0) {
    return <EmptyState icon={KanbanSquare} title="Nenhuma oportunidade" description="Clique em “Nova oportunidade” e escolha a empresa. Também dá para criar pela página de cada empresa."
      action={<Link href="/pipeline/nova" className="text-sm font-medium text-brand-600 hover:text-brand-700">+ Nova oportunidade</Link>} />;
  }
  const deals = rows.map((d) => ({
    id: d.id,
    stage: d.stage as Stage,
    value: d.proposal_value ?? d.estimated_value,
    probability: d.probability,
    expected_close_date: d.expected_close_date,
    companyId: d.company.id,
    companyName: d.company.name,
    service: d.service?.name ?? null,
    responsible: d.responsible?.full_name || d.responsible?.email || null,
    doNotContact: d.company.do_not_contact,
  }));
  return <PipelineBoard deals={deals} />;
}
