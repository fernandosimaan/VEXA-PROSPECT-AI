import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth/user";
import { listCompanyContactOptions, listCompanyOptions, listServiceOptions, listTeam } from "@/lib/crm/pipeline-queries";
import { uuidSchema } from "@/lib/crm/validation";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { DealForm } from "@/components/pipeline/forms";
import { Building2 } from "lucide-react";

export const metadata: Metadata = { title: "Nova oportunidade" };

export default function NovaOportunidadePage({ searchParams }: PageProps<"/pipeline/nova">) {
  return (
    <>
      <PageHeader title="Nova oportunidade" description="Escolha a empresa e preencha o que já souber; dá para completar depois." />
      <Suspense fallback={<Skeleton className="h-96 w-full max-w-3xl rounded-xl" />}><Content searchParams={searchParams} /></Suspense>
    </>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/pipeline/nova">["searchParams"] }) {
  await getCurrentUser();
  const sp = await searchParams;
  const preset = typeof sp.empresa === "string" && uuidSchema.safeParse(sp.empresa).success ? sp.empresa : "";
  const [companies, services, team, contacts] = await Promise.all([
    listCompanyOptions(), listServiceOptions(), listTeam(), preset ? listCompanyContactOptions(preset) : Promise.resolve([]),
  ]);
  if (companies.length === 0) {
    return <EmptyState icon={Building2} title="Cadastre uma empresa primeiro" description="Toda oportunidade pertence a uma empresa."
      action={<Link href="/empresas/nova" className="text-sm font-medium text-brand-600">Cadastrar empresa</Link>} />;
  }
  return (
    <Card className="max-w-3xl"><CardBody>
      <DealForm initial={{ company_id: preset }} companies={companies} services={services} contacts={contacts} team={team} />
      <p className="mt-4 text-xs text-muted">Depois de criar, a oportunidade aparece no <Link href="/pipeline" className="text-brand-600">Pipeline</Link> e na página da empresa.</p>
    </CardBody></Card>
  );
}
