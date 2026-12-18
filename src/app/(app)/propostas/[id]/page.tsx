import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth/user";
import { getProposal, listCompanyDeals, listServiceOptions } from "@/lib/crm/pipeline-queries";
import { STAGE_LABEL, formatMoney, moneyInput, type Stage } from "@/lib/crm/pipeline";
import { uuidSchema } from "@/lib/crm/validation";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { ProposalForm } from "@/components/pipeline/forms";

export const metadata: Metadata = { title: "Proposta" };

export default function ProposalPage({ params }: PageProps<"/propostas/[id]">) {
  return (
    <>
      <PageHeader title="Proposta" />
      <Suspense fallback={<Skeleton className="h-72 w-full max-w-2xl rounded-xl" />}><Content params={params} /></Suspense>
    </>
  );
}

async function Content({ params }: { params: PageProps<"/propostas/[id]">["params"] }) {
  await getCurrentUser();
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const p = await getProposal(id);
  if (!p) notFound();
  const [services, deals] = await Promise.all([listServiceOptions(), listCompanyDeals(p.company_id)]);
  const dealOpts = deals.map((d) => ({ id: d.id, name: `${STAGE_LABEL[d.stage as Stage]} · ${formatMoney(d.proposal_value ?? d.estimated_value)}` }));
  return (
    <div className="max-w-2xl space-y-4">
      <p className="text-sm text-muted">Empresa: <Link href={`/empresas/${p.company_id}`} className="font-medium text-brand-600">{p.company?.name}</Link></p>
      <Card><CardBody>
        <ProposalForm services={services} deals={dealOpts} next="/propostas"
          initial={{ id: p.id, company_id: p.company_id, deal_id: p.deal_id, service_id: p.service_id, value: moneyInput(p.value),
            status: p.status, valid_until: p.valid_until, notes: p.notes }} />
      </CardBody></Card>
    </div>
  );
}
