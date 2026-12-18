import Link from "next/link";
import { Check, RotateCcw, X } from "lucide-react";
import { setTaskStatusAction } from "@/lib/crm/pipeline-actions";
import { PRIORITY, PRIORITY_TONE, TASK_STATUS, formatDate, isOverdue, type Priority, type TaskStatus } from "@/lib/crm/pipeline";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type TaskRowData = {
  id: string; title: string; due_date: string | null; priority: string; status: string;
  company: { id: string; name: string } | null; assignee: { full_name: string | null; email: string | null } | null;
};

function StatusButton({ id, status, label, icon: Icon, className }: { id: string; status: TaskStatus; label: string; icon: typeof Check; className: string }) {
  return (
    <form action={setTaskStatusAction}>
      <input type="hidden" name="id" value={id} /><input type="hidden" name="status" value={status} />
      <button type="submit" title={label} aria-label={label} className={cn("rounded-md p-1.5", className)}><Icon className="size-4" /></button>
    </form>
  );
}

export function TaskList({ tasks, showCompany = true }: { tasks: TaskRowData[]; showCompany?: boolean }) {
  if (tasks.length === 0) return <p className="text-sm text-muted">Nenhuma tarefa.</p>;
  return (
    <ul className="divide-y divide-line rounded-lg border border-line bg-white">
      {tasks.map((t) => {
        const overdue = isOverdue(t.due_date, t.status);
        const pending = t.status === "pending";
        return (
          <li key={t.id} className="flex items-start gap-3 px-4 py-3">
            {pending
              ? <StatusButton id={t.id} status="done" label="Concluir" icon={Check} className="border border-line text-muted hover:border-emerald-400 hover:text-emerald-600" />
              : <StatusButton id={t.id} status="pending" label="Reabrir" icon={RotateCcw} className="text-muted hover:text-ink" />}
            <div className="min-w-0 flex-1">
              <Link href={`/tarefas/${t.id}`} className={cn("text-sm font-medium hover:text-brand-600", pending ? "text-ink" : "text-muted line-through")}>{t.title}</Link>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                <span className={cn(overdue && "font-medium text-red-600")}>{t.due_date ? `${overdue ? "Atrasada · " : ""}${formatDate(t.due_date)}` : "Sem prazo"}</span>
                {showCompany && t.company && <Link href={`/empresas/${t.company.id}`} className="text-brand-600 hover:text-brand-700">{t.company.name}</Link>}
                <span>{t.assignee?.full_name || t.assignee?.email || "Sem responsável"}</span>
                <Badge tone={PRIORITY_TONE[t.priority as Priority] ?? "neutral"}>{PRIORITY[t.priority as Priority] ?? t.priority}</Badge>
                {!pending && <Badge>{TASK_STATUS[t.status as TaskStatus]}</Badge>}
              </div>
            </div>
            {pending && <StatusButton id={t.id} status="cancelled" label="Cancelar" icon={X} className="text-muted hover:text-red-600" />}
          </li>
        );
      })}
    </ul>
  );
}
