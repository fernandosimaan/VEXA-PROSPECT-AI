import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BellRing } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/user";
import { getSuggestions } from "@/lib/reports/queries";
import { SUGGESTION_KIND } from "@/lib/reports/rules";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { CreateTaskButton } from "@/components/reports/create-task-button";

export const metadata: Metadata = { title: "Follow-up" };

const PRIORITY: Record<string, { label: string; tone: "danger" | "warning" | "neutral" }> = {
  high: { label: "Alta", tone: "danger" }, medium: { label: "Média", tone: "warning" }, low: { label: "Baixa", tone: "neutral" },
};

export default function AcompanhamentoPage() {
  return (
    <>
      <PageHeader title="Follow-up" description="Quem precisa de atenção agora: abordagens sem resposta, oportunidades paradas, propostas sem retorno e leads quentes sem contato." />
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}><Content /></Suspense>
    </>
  );
}

async function Content() {
  await getCurrentUser();
  const items = await getSuggestions();
  if (items.length === 0)
    return <EmptyState icon={BellRing} title="Tudo em dia" description="Nenhum acompanhamento pendente. Empresas “não contatar” e sugestões que já viraram tarefa não aparecem." />;

  return (
    <div className="max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">{items.length} sugestão(ões). Cada uma vira uma tarefa com prazo pela prioridade; enquanto a tarefa estiver pendente, a sugestão some daqui.</p>
        <CreateTaskButton suggestionKey="all" label={`Criar todas as ${items.length} tarefas`} variant="primary" />
      </div>
      <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
        {items.map((s) => {
          const p = PRIORITY[s.priority] ?? PRIORITY.medium;
          return (
            <li key={s.key} className="flex flex-wrap items-start justify-between gap-3 p-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={p.tone}>{p.label}</Badge>
                  <Badge>{SUGGESTION_KIND[s.kind] ?? s.kind}</Badge>
                  <Link href={s.deal_id ? `/pipeline/${s.deal_id}` : `/empresas/${s.company_id}`} className="font-medium text-ink hover:text-brand-600">{s.company_name}</Link>
                </div>
                <p className="mt-1 text-sm text-ink">{s.title}</p>
                <p className="text-xs text-muted">{s.detail}</p>
              </div>
              <CreateTaskButton suggestionKey={s.key} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
