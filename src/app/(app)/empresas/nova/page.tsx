import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { CompanyForm } from "@/components/crm/company-form";

export const metadata: Metadata = { title: "Nova empresa" };

export default function NovaEmpresaPage() {
  return (
    <>
      <PageHeader title="Nova empresa" description="Cadastro manual. O sistema avisa se já existir empresa com o mesmo site ou telefone." />
      <CompanyForm mode="create" />
    </>
  );
}
