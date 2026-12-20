import Link from "next/link";
import { Suspense } from "react";
import { BellRing, CalendarDays, MessageCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatSlot } from "@/lib/agenda/slots";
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
        <AgendaAndInbox />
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

/** Reuniões dos próximos 7 dias e conversas aguardando a equipe. */
async function AgendaAndInbox() {
  await getCurrentUser();
  const supabase = await createClient();
  const now = new Date();
  const [{ data: meetings }, { count: waiting }] = await Promise.all([
    supabase.from("meetings").select("id, title, starts_at, meet_link").eq("status", "scheduled")
      .gte("starts_at", now.toISOString()).lte("starts_at", new Date(now.getTime() + 7 * 86_400_000).toISOString()).order("starts_at").limit(5),
    supabase.from("conversations").select("id", { count: "exact", head: true }).eq("status", "human"),
  ]);
  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-2">
      <Card className="min-w-0">
        <CardHeader title="Reuniões dos próximos 7 dias" description={`${meetings?.length ?? 0} marcada(s).`}
          action={<Link href="/agenda" className="text-sm font-medium text-brand-600 hover:text-brand-700">Agenda →</Link>} />
        <CardBody>
          {!meetings?.length ? <p className="text-sm text-muted">Nenhuma reunião marcada.</p> : (
            <ul className="space-y-2">
              {meetings.map((m) => (
                <li key={m.id} className="flex items-center gap-2 text-sm text-ink">
                  <CalendarDays className="size-4 shrink-0 text-muted" aria-hidden />
                  <span className="min-w-0 flex-1 truncate"><b>{formatSlot(new Date(m.starts_at))}</b> · {m.title}</span>
                  {m.meet_link && <a href={m.meet_link} target="_blank" rel="noopener noreferrer" className="text-brand-600 hover:text-brand-700">Meet</a>}
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
      <Link href="/bot" className="block min-w-0">
        <Card className="h-full hover:border-brand-200">
          <CardHeader title="Conversas aguardando vocês" description="Clientes no WhatsApp que estão com a equipe (o bot não responde)." />
          <CardBody className="flex items-center gap-3">
            <MessageCircle className="size-6 text-brand-600" aria-hidden />
            <span className="text-3xl font-bold text-ink">{waiting ?? 0}</span>
            <span className="text-sm text-muted">{(waiting ?? 0) === 1 ? "conversa" : "conversas"} · abrir Bot WhatsApp →</span>
          </CardBody>
        </Card>
      </Link>
    </div>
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
