import type { Metadata } from "next";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth/user";
import { listActiveServices } from "@/lib/hunter/queries";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { CampaignForm } from "@/components/hunter/campaign-form";

export const metadata: Metadata = { title: "Nova campanha" };

export default function NovaCampanhaPage() {
  return (
    <>
      <PageHeader title="Nova campanha" description="Depois de criar, clique em “Executar busca” para trazer as empresas do Google Maps." />
      <Suspense fallback={<Skeleton className="h-80 w-full max-w-2xl rounded-xl" />}><Content /></Suspense>
    </>
  );
}

async function Content() {
  await getCurrentUser();
  return <CampaignForm services={await listActiveServices()} />;
}
