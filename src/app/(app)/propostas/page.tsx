import type { Metadata } from "next";
import { ModulePlaceholder } from "@/components/module-placeholder";

export const metadata: Metadata = { title: "Propostas" };

export default function Page() {
  return <ModulePlaceholder href="/propostas" description="Propostas comerciais e seu andamento." />;
}
