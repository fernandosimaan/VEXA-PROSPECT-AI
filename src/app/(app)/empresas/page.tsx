import type { Metadata } from "next";
import { ModulePlaceholder } from "@/components/module-placeholder";

export const metadata: Metadata = { title: "Empresas" };

export default function Page() {
  return <ModulePlaceholder href="/empresas" description="Cadastro, busca, filtros e arquivamento de empresas." />;
}
