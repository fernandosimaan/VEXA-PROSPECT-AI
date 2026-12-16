import { Suspense } from "react";
import { BarChart3 } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { SystemStatus } from "@/components/system-status";

export default function DashboardPage() {
  return (
    <>
      <PageHeader title="Dashboard" description="Visão geral da operação comercial." />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 [&>*]:min-w-0">
        <div className="lg:col-span-2">
          <EmptyState
            icon={BarChart3}
            title="Indicadores chegam na Etapa 3"
            description="Total de empresas, leads ativos, negociações, tarefas pendentes, propostas e receita fechada — todos calculados com dados reais do Supabase após o login."
          />
        </div>

        <Card>
          <CardHeader title="Status do sistema" description="Verificado a cada acesso." />
          <CardBody>
            <Suspense fallback={<StatusSkeleton />}>
              <SystemStatus />
            </Suspense>
          </CardBody>
        </Card>
      </div>
    </>
  );
}

function StatusSkeleton() {
  return (
    <div className="space-y-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <Skeleton key={i} className="h-9 w-full" />
      ))}
    </div>
  );
}
