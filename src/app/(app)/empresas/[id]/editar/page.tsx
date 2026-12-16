import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth/user";
import { getCompany } from "@/lib/crm/queries";
import { uuidSchema } from "@/lib/crm/validation";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { CompanyForm } from "@/components/crm/company-form";

export const metadata: Metadata = { title: "Editar empresa" };

export default function EditarEmpresaPage({ params }: PageProps<"/empresas/[id]/editar">) {
  return (
    <>
      <PageHeader title="Editar empresa" />
      <Suspense fallback={<Skeleton className="h-96 w-full max-w-3xl rounded-xl" />}>
        <Content params={params} />
      </Suspense>
    </>
  );
}

async function Content({ params }: { params: PageProps<"/empresas/[id]/editar">["params"] }) {
  await getCurrentUser();
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const c = await getCompany(id);
  if (!c) notFound();
  return <CompanyForm mode="edit" initial={c} />;
}
