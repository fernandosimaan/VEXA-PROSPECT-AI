import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth/user";
import { getTask, listTeam } from "@/lib/crm/pipeline-queries";
import { isoToDateInput } from "@/lib/crm/pipeline";
import { uuidSchema } from "@/lib/crm/validation";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { TaskForm } from "@/components/pipeline/forms";

export const metadata: Metadata = { title: "Editar tarefa" };

export default function TaskPage({ params }: PageProps<"/tarefas/[id]">) {
  return (
    <>
      <PageHeader title="Editar tarefa" />
      <Suspense fallback={<Skeleton className="h-72 w-full max-w-2xl rounded-xl" />}><Content params={params} /></Suspense>
    </>
  );
}

async function Content({ params }: { params: PageProps<"/tarefas/[id]">["params"] }) {
  await getCurrentUser();
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const t = await getTask(id);
  if (!t) notFound();
  const team = await listTeam();
  return (
    <div className="max-w-2xl space-y-4">
      {t.company && <p className="text-sm text-muted">Empresa: <Link href={`/empresas/${t.company.id}`} className="font-medium text-brand-600">{t.company.name}</Link></p>}
      <Card><CardBody>
        <TaskForm team={team} next={t.company ? `/empresas/${t.company.id}` : "/tarefas"}
          initial={{ id: t.id, title: t.title, description: t.description, due_date: isoToDateInput(t.due_date), priority: t.priority,
            assigned_to: t.assigned_to, company_id: t.company_id, deal_id: t.deal_id }} />
      </CardBody></Card>
    </div>
  );
}
