import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { CalendarCheck2, CircleDashed, Trash2, Video } from "lucide-react";
import { getCurrentUser, isAdmin } from "@/lib/auth/user";
import { getAgendaOverview } from "@/lib/agenda/queries";
import { formatSlot, WEEKDAYS } from "@/lib/agenda/slots";
import { removeAvailabilityAction, removeBlockAction, setMeetingStatusAction } from "@/lib/agenda/actions";
import { AvailabilityForm, BlockForm, BookForm, CancelMeetingButton, DisconnectGoogleButton, RulesForm } from "@/components/agenda/forms";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { FormAlert } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Agenda" };

const STATUS: Record<string, { label: string; tone: "brand" | "success" | "neutral" | "danger" }> = {
  scheduled: { label: "Marcada", tone: "brand" }, done: { label: "Realizada", tone: "success" },
  cancelled: { label: "Cancelada", tone: "neutral" }, no_show: { label: "Não compareceu", tone: "danger" },
};
const GOOGLE_MSG: Record<string, { tone: "success" | "error"; text: string }> = {
  ok: { tone: "success", text: "Google Agenda conectado." },
  erro: { tone: "error", text: "Não foi possível conectar o Google Agenda." },
  sem_permissao: { tone: "error", text: "Somente administradores conectam o Google Agenda." },
  nao_configurado: { tone: "error", text: "Faltam GOOGLE_OAUTH_CLIENT_ID e GOOGLE_OAUTH_CLIENT_SECRET no servidor." },
};
const day = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Sao_Paulo" });
const hm = (t: string) => t.slice(0, 5);

export default function AgendaPage({ searchParams }: PageProps<"/agenda">) {
  return (
    <>
      <PageHeader title="Agenda" description="Reuniões de 30 min com Google Meet, marcadas pelo bot ou pela equipe, sincronizadas com o Google Agenda." />
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}><Content searchParams={searchParams} /></Suspense>
    </>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/agenda">["searchParams"] }) {
  await connection();
  const [user, sp] = await Promise.all([getCurrentUser(), searchParams]);
  const admin = isAdmin(user);
  const o = await getAgendaOverview();
  const flash = typeof sp.google === "string" ? GOOGLE_MSG[sp.google] : undefined;
  const detail = typeof sp.detalhe === "string" ? sp.detalhe : "";
  const upcoming = o.meetings.filter((m) => m.status === "scheduled" && new Date(m.ends_at) >= new Date());
  const past = o.meetings.filter((m) => !upcoming.includes(m));

  return (
    <div className="max-w-5xl space-y-6">
      {flash && <FormAlert tone={flash.tone}>{flash.text}{detail && ` ${detail}`}</FormAlert>}

      <Card>
        <CardHeader title="Google Agenda" description={o.google.connected ? `Conectado${o.google.email ? ` a ${o.google.email}` : ""}. Compromissos de lá também bloqueiam horários.` : "Conecte para o bot e a equipe marcarem reuniões com Meet."}
          action={admin && (o.google.connected ? <DisconnectGoogleButton /> : o.google.configured
            ? <a href="/api/google/connect" className="inline-flex h-8 items-center rounded-lg bg-brand-600 px-3 text-sm font-medium text-white hover:bg-brand-700">Conectar Google Agenda</a>
            : null)} />
        <CardBody className="text-sm">
          {o.google.connected
            ? <span className="inline-flex items-center gap-2 text-emerald-700"><CalendarCheck2 className="size-4" aria-hidden /> Sincronização ativa</span>
            : <span className="inline-flex items-center gap-2 text-muted"><CircleDashed className="size-4" aria-hidden />
                {o.google.configured ? (admin ? "Clique em “Conectar Google Agenda” e entre com vexaflows@gmail.com." : "Peça a um administrador para conectar.") : "Acesso do Google ainda não configurado no servidor (GOOGLE_OAUTH_CLIENT_ID/SECRET)."}
              </span>}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Próximas reuniões" description={`${upcoming.length} marcada(s).`} />
        <CardBody className="p-0">
          {upcoming.length === 0 ? <p className="px-5 py-4 text-sm text-muted">Nenhuma reunião marcada.</p> : (
            <ul className="divide-y divide-line">
              {upcoming.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">{formatSlot(new Date(m.starts_at))} · {m.title}</p>
                    <p className="text-xs text-muted">
                      {[m.company?.name, m.contact_name, m.phone && `WhatsApp ${m.phone}`, m.source === "bot" ? "marcada pelo bot" : "marcada no CRM"].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {m.meet_link && <a href={m.meet_link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:text-brand-700"><Video className="size-4" aria-hidden /> Meet</a>}
                    <form action={setMeetingStatusAction}><input type="hidden" name="id" value={m.id} /><input type="hidden" name="status" value="done" />
                      <button className="h-8 rounded-lg px-2 text-sm text-muted hover:bg-brand-50 hover:text-ink">Realizada</button></form>
                    <form action={setMeetingStatusAction}><input type="hidden" name="id" value={m.id} /><input type="hidden" name="status" value="no_show" />
                      <button className="h-8 rounded-lg px-2 text-sm text-muted hover:bg-brand-50 hover:text-ink">Faltou</button></form>
                    <CancelMeetingButton id={m.id} />
                  </div>
                </li>
              ))}
            </ul>
          )}
          {past.length > 0 && (
            <details className="border-t border-line px-5 py-3">
              <summary className="cursor-pointer text-sm text-muted">Últimos 7 dias e canceladas ({past.length})</summary>
              <ul className="mt-2 space-y-1">
                {past.map((m) => (
                  <li key={m.id} className="flex items-center gap-2 text-sm text-ink">
                    <Badge tone={STATUS[m.status]?.tone ?? "neutral"}>{STATUS[m.status]?.label ?? m.status}</Badge>
                    {formatSlot(new Date(m.starts_at))} · {m.title}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </CardBody>
      </Card>

      {o.google.connected && (
        <Card>
          <CardHeader title="Marcar reunião" description="Só aparecem horários livres no CRM e no Google Agenda." />
          <CardBody>
            {o.slotsError ? <FormAlert tone="error">{o.slotsError}</FormAlert>
              : <BookForm slots={o.slots.map((s) => ({ value: s.toISOString(), label: formatSlot(s) }))} />}
          </CardBody>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader title="Horários de atendimento" description="Faixas semanais em que aceitamos reuniões (horário de Brasília)." />
          <CardBody className="space-y-4">
            <ul className="space-y-1.5">
              {WEEKDAYS.map((label, wd) => {
                const items = o.weekly.filter((w) => w.weekday === wd);
                return (
                  <li key={wd} className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="w-16 shrink-0 font-medium text-ink">{label.slice(0, 3)}</span>
                    {items.length === 0 ? <span className="text-muted">—</span> : items.map((w) => (
                      <span key={w.id} className="inline-flex items-center gap-1 rounded-md bg-brand-50 px-2 py-0.5 text-ink">
                        {hm(w.start_time)}–{hm(w.end_time)}
                        {admin && <form action={removeAvailabilityAction} className="inline-flex"><input type="hidden" name="id" value={w.id} />
                          <button aria-label={`Remover ${label} ${hm(w.start_time)}`} className="text-muted hover:text-red-600"><Trash2 className="size-3.5" aria-hidden /></button></form>}
                      </span>
                    ))}
                  </li>
                );
              })}
            </ul>
            {admin && <AvailabilityForm />}
          </CardBody>
        </Card>

        <Card className="min-w-0">
          <CardHeader title="Bloqueios" description="Dias em que não marcamos reuniões (feriados, viagens)." />
          <CardBody className="space-y-4">
            {o.blocks.length === 0 ? <p className="text-sm text-muted">Nenhum bloqueio futuro.</p> : (
              <ul className="space-y-1.5">
                {o.blocks.map((b) => (
                  <li key={b.id} className="flex items-center justify-between gap-2 text-sm text-ink">
                    <span>{day.format(new Date(b.starts_at))}{day.format(new Date(new Date(b.ends_at).getTime() - 1)) !== day.format(new Date(b.starts_at)) && ` a ${day.format(new Date(new Date(b.ends_at).getTime() - 1))}`}{b.reason && ` · ${b.reason}`}</span>
                    <form action={removeBlockAction}><input type="hidden" name="id" value={b.id} />
                      <button aria-label="Remover bloqueio" className="text-muted hover:text-red-600"><Trash2 className="size-4" aria-hidden /></button></form>
                  </li>
                ))}
              </ul>
            )}
            <BlockForm />
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Regras" description={admin ? "Valem para o bot e para marcações manuais." : "Somente leitura."} />
        <CardBody>
          {admin ? <RulesForm r={o.rules} /> : (
            <p className="text-sm text-muted">{o.rules.meeting_minutes} min · intervalo {o.rules.buffer_minutes} min · antecedência {o.rules.min_notice_hours} h · até {o.rules.horizon_days} dias</p>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
