import type { Metadata } from "next";
import { Suspense } from "react";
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
      <PageHeader title="Pipeline" description="Arraste os cards entre as etapas (no celular, use “Mover para”). Novas oportunidades são criadas na página da empresa." />
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}><Board /></Suspense>
    </>
  );
}

async function Board() {
  await getCurrentUser();
  const rows = await listBoardDeals();
  if (rows.length === 0) {
    return <EmptyState icon={KanbanSquare} title="Nenhuma oportunidade" description="Abra uma empresa e clique em “Nova oportunidade” para começar o pipeline." />;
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
