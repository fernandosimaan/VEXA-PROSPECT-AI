import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth/user";
import { getDeal, listCompanyContactOptions, listServiceOptions, listTeam } from "@/lib/crm/pipeline-queries";
import { archiveDealAction } from "@/lib/crm/pipeline-actions";
import { moneyInput } from "@/lib/crm/pipeline";
import { uuidSchema } from "@/lib/crm/validation";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { DealForm } from "@/components/pipeline/forms";

export const metadata: Metadata = { title: "Oportunidade" };

export default function DealPage({ params, searchParams }: PageProps<"/pipeline/[id]">) {
  return (
    <>
      <PageHeader title="Oportunidade" />
      <Suspense fallback={<Skeleton className="h-96 w-full max-w-3xl rounded-xl" />}><Content params={params} searchParams={searchParams} /></Suspense>
    </>
  );
}

async function Content({ params, searchParams }: Pick<PageProps<"/pipeline/[id]">, "params" | "searchParams">) {
  await getCurrentUser();
  const { id } = await params;
  const sp = await searchParams;
  if (!uuidSchema.safeParse(id).success) notFound();
  const d = await getDeal(id);
  if (!d) notFound();
  const [services, contacts, team] = await Promise.all([listServiceOptions(), listCompanyContactOptions(d.company_id), listTeam()]);
  const markLost = sp.perdido === "1";
  return (
    <div className="max-w-3xl space-y-4">
      <p className="text-sm text-muted">Empresa: <Link href={`/empresas/${d.company_id}`} className="font-medium text-brand-600">{d.company?.name}</Link></p>
      <Card><CardBody>
        <DealForm
          next="/pipeline"
          focusLost={markLost}
          services={services} contacts={contacts} team={team}
          initial={{
            id: d.id, company_id: d.company_id, contact_id: d.contact_id, service_id: d.service_id,
            responsible_user: d.responsible_user, stage: markLost ? "lost" : d.stage,
            estimated_value: moneyInput(d.estimated_value), probability: d.probability?.toString(),
            expected_close_date: d.expected_close_date, lost_reason: d.lost_reason,
          }}
        />
      </CardBody></Card>
      <form action={archiveDealAction}>
        <input type="hidden" name="id" value={d.id} />
        <button type="submit" className="text-sm text-muted hover:text-red-600">Arquivar oportunidade</button>
      </form>
    </div>
  );
}
