import type { Metadata } from "next";
import { Suspense } from "react";
import { getCurrentUser, isAdmin } from "@/lib/auth/user";
import { AccessDenied } from "@/components/access-denied";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { SystemStatus } from "@/components/system-status";
import { AiSettings } from "@/components/ai/ai-settings";

export const metadata: Metadata = { title: "Configurações" };

export default function ConfiguracoesPage() {
  return (
    <>
      <PageHeader
        title="Configurações"
        description="Integrações e parâmetros do sistema. Credenciais ficam em variáveis de ambiente e nunca são exibidas aqui."
      />
      <Suspense fallback={<Skeleton className="h-64 w-full max-w-2xl" />}>
        <AdminOnly />
      </Suspense>
    </>
  );
}

async function AdminOnly() {
  const user = await getCurrentUser();
  if (!isAdmin(user)) return <AccessDenied />;
  return (
    <div className="space-y-6">
      <Card className="min-w-0 max-w-2xl">
        <CardHeader title="Integrações" description="Conexão verificada em tempo real." />
        <CardBody>
          <SystemStatus />
        </CardBody>
      </Card>
      <AiSettings />
    </div>
  );
}
