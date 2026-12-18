import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth/user";
import { listTasks, listTeam, type TaskFilter } from "@/lib/crm/pipeline-queries";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { TaskForm } from "@/components/pipeline/forms";
import { TaskList } from "@/components/pipeline/task-list";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Tarefas" };

const VIEWS = [
  { key: "minhas", label: "Minhas pendentes", f: { status: "pending", mine: true, overdue: false } },
  { key: "atrasadas", label: "Atrasadas", f: { status: "pending", mine: false, overdue: true } },
  { key: "pendentes", label: "Todas pendentes", f: { status: "pending", mine: false, overdue: false } },
  { key: "concluidas", label: "Concluídas", f: { status: "done", mine: false, overdue: false } },
  { key: "canceladas", label: "Canceladas", f: { status: "cancelled", mine: false, overdue: false } },
] as const;

export default function TarefasPage({ searchParams }: PageProps<"/tarefas">) {
  return (
    <>
      <PageHeader title="Tarefas" description="Acompanhamentos do time. Tarefas ligadas a uma empresa também aparecem na página dela." />
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}><Content searchParams={searchParams} /></Suspense>
    </>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/tarefas">["searchParams"] }) {
  const user = await getCurrentUser();
  const sp = await searchParams;
  const view = VIEWS.find((v) => v.key === sp.ver) ?? VIEWS[0];
  const [tasks, team] = await Promise.all([listTasks({ ...view.f, userId: user.id } as TaskFilter), listTeam()]);
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 [&>*]:min-w-0">
      <div className="space-y-4 lg:col-span-2">
        <nav className="flex flex-wrap gap-2" aria-label="Filtros">
          {VIEWS.map((v) => (
            <Link key={v.key} href={v.key === "minhas" ? "/tarefas" : `/tarefas?ver=${v.key}`}
              className={cn("rounded-full border px-3 py-1.5 text-sm", v.key === view.key ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white text-ink hover:bg-brand-50")}>
              {v.label}
            </Link>
          ))}
        </nav>
        <TaskList tasks={tasks} />
      </div>
      <Card className="h-fit">
        <CardHeader title="Nova tarefa" description="Sem empresa. Para ligar a uma empresa, crie na página dela." />
        <CardBody><TaskForm initial={{}} team={team} /></CardBody>
      </Card>
    </div>
  );
}
