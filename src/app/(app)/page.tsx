import Link from "next/link";
import { Suspense } from "react";
import { BellRing } from "lucide-react";
import { getSuggestions } from "@/lib/reports/queries";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { DashboardMetrics } from "@/components/dashboard/metrics";
import { SystemStatus } from "@/components/system-status";
import { getCurrentUser, isAdmin } from "@/lib/auth/user";

export default function DashboardPage() {
  return (
    <>
      <PageHeader title="Dashboard" description="Visão geral da operação comercial, com dados reais do banco." />

      <Suspense fallback={null}>
        <FollowupBanner />
      </Suspense>

      <Suspense fallback={<MetricsSkeleton />}>
        <DashboardMetrics />
      </Suspense>

      <Suspense fallback={null}>
        <AdminStatus />
      </Suspense>
    </>
  );
}

/** Aviso de acompanhamentos pendentes (só aparece se houver). */
async function FollowupBanner() {
  await getCurrentUser();
  const items = await getSuggestions();
  if (items.length === 0) return null;
  const high = items.filter((i) => i.priority === "high").length;
  return (
    <Link href="/acompanhamento" className="mb-6 flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 hover:bg-amber-100">
      <BellRing className="size-5 shrink-0" aria-hidden />
      <span><b>{items.length}</b> acompanhamento(s) pendente(s){high ? `, ${high} com prioridade alta` : ""}. Ver Follow-up →</span>
    </Link>
  );
}

/** Status das integrações: só para administradores. */
async function AdminStatus() {
  const user = await getCurrentUser();
  if (!isAdmin(user)) return null;
  return (
    <Card className="mt-6 min-w-0 max-w-2xl">
      <CardHeader title="Status do sistema" description="Visível apenas para administradores." />
      <CardBody>
        <SystemStatus />
      </CardBody>
    </Card>
  );
}

function MetricsSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 6 }).map((_, i) => (
        <Skeleton key={i} className="h-32 w-full rounded-xl" />
      ))}
    </div>
  );
}
