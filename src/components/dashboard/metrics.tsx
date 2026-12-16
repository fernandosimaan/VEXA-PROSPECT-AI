import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { AlertTriangle, Building2, ClipboardList, FileText, Handshake, TrendingUp, Users } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/user";
import { createClient } from "@/lib/supabase/server";
import { formatBRL, formatInt, metricsSchema, plural } from "@/lib/dashboard";
import { FormAlert } from "@/components/ui/form";
import { cn } from "@/lib/utils";

type Tile = { label: string; value: string; detail?: string; href: string; icon: LucideIcon; highlight?: boolean; warn?: boolean };

/** Indicadores reais (RPC dashboard_metrics, respeita RLS). Renderizado dentro de <Suspense>. */
export async function DashboardMetrics() {
  await getCurrentUser(); // garante sessão válida e perfil ativo
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("dashboard_metrics");
  const parsed = metricsSchema.safeParse(data);

  if (error || !parsed.success) {
    return <FormAlert>Não foi possível carregar os indicadores agora. Tente recarregar a página.</FormAlert>;
  }
  const m = parsed.data;

  const tiles: Tile[] = [
    { label: "Total de empresas", value: formatInt(m.total_companies), detail: "não arquivadas", href: "/empresas", icon: Building2 },
    { label: "Leads ativos", value: formatInt(m.active_leads), detail: "novos ou qualificados", href: "/empresas", icon: Users },
    {
      label: "Negociações",
      value: formatInt(m.open_deals),
      detail: m.open_deals ? `${formatBRL(m.open_deals_value)} em aberto` : "nenhuma em aberto",
      href: "/pipeline",
      icon: Handshake,
    },
    {
      label: "Tarefas pendentes",
      value: formatInt(m.pending_tasks),
      detail: m.overdue_tasks ? plural(m.overdue_tasks, "atrasada", "atrasadas") : "nenhuma atrasada",
      href: "/tarefas",
      icon: ClipboardList,
      warn: m.overdue_tasks > 0,
    },
    {
      label: "Propostas em aberto",
      value: formatInt(m.open_proposals),
      detail: m.open_proposals ? formatBRL(m.open_proposals_value) : "rascunhos e enviadas",
      href: "/propostas",
      icon: FileText,
    },
    {
      label: "Receita fechada",
      value: formatBRL(m.closed_revenue),
      detail: plural(m.won_deals, "negócio ganho", "negócios ganhos"),
      href: "/pipeline",
      icon: TrendingUp,
      highlight: true,
    },
  ];

  const empty = m.total_companies === 0 && m.open_deals === 0 && m.pending_tasks === 0 && m.won_deals === 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {tiles.map((t) => (
          <Link
            key={t.label}
            href={t.href}
            className={cn(
              "group rounded-xl border p-5 shadow-sm transition-colors",
              t.highlight
                ? "border-brand-700 bg-brand-950 text-white hover:bg-brand-900"
                : "border-line bg-white hover:border-brand-200",
            )}
          >
            <div className="flex items-center justify-between">
              <p className={cn("text-sm font-medium", t.highlight ? "text-brand-200" : "text-muted")}>{t.label}</p>
              <t.icon className={cn("size-5", t.highlight ? "text-accent-400" : "text-brand-500")} aria-hidden />
            </div>
            <p className={cn("mt-3 text-3xl font-bold tracking-tight", t.highlight ? "text-white" : "text-ink")}>{t.value}</p>
            {t.detail && (
              <p
                className={cn(
                  "mt-1 flex items-center gap-1 text-xs",
                  t.warn ? "font-medium text-amber-700" : t.highlight ? "text-brand-300" : "text-muted",
                )}
              >
                {t.warn && <AlertTriangle className="size-3.5" aria-hidden />}
                {t.detail}
              </p>
            )}
          </Link>
        ))}
      </div>
      {empty && (
        <FormAlert tone="info">
          O banco ainda não tem empresas nem negociações. Os indicadores serão preenchidos conforme o CRM for usado
          (cadastro de empresas na Etapa 4).
        </FormAlert>
      )}
    </div>
  );
}
