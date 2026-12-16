import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { SystemStatus } from "@/components/system-status";

export const metadata: Metadata = { title: "Configurações" };

export default function ConfiguracoesPage() {
  return (
    <>
      <PageHeader
        title="Configurações"
        description="Integrações e parâmetros do sistema. Credenciais ficam em variáveis de ambiente e nunca são exibidas aqui."
      />
      <Card className="min-w-0 max-w-2xl">
        <CardHeader title="Integrações" description="Conexão verificada em tempo real." />
        <CardBody>
          <Suspense fallback={<Skeleton className="h-40 w-full" />}>
            <SystemStatus />
          </Suspense>
        </CardBody>
      </Card>
    </>
  );
}
