import type { Metadata } from "next";
import { ModulePlaceholder } from "@/components/module-placeholder";

export const metadata: Metadata = { title: "Pipeline" };

export default function Page() {
  return <ModulePlaceholder href="/pipeline" description="Oportunidades em Kanban, do novo lead ao fechamento." />;
}
