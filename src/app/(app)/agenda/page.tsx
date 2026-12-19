import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { CalendarCheck2, CircleDashed, Trash2, Video } from "lucide-react";
import { getCurrentUser, isAdmin } from "@/lib/auth/user";
import { getAgendaOverview } from "@/lib/agenda/queries";
import { formatRanges, formatSlot, WEEKDAYS } from "@/lib/agenda/slots";
import { removeBlockAction, removeDateHoursAction, setMeetingStatusAction } from "@/lib/agenda/actions";
import { BlockForm, DateHoursForm, BookForm, CancelMeetingButton, DisconnectGoogleButton, RulesForm, WeekForm } from "@/components/agenda/forms";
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
const dayHour = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const timeOf = (d: Date) => dayHour.format(d).split(" ").pop()!.replace(",", "");
/** "24/12/26" (dia inteiro), "24/12/26 a 26/12/26" ou "22/12 10:00 → 11:30" */
function blockLabel(startIso: string, endIso: string) {
  const s = new Date(startIso), e = new Date(endIso);
  const wholeDays = timeOf(s) === "00:00" && timeOf(e) === "00:00";
  if (!wholeDays) return `${dayHour.format(s)} → ${day.format(s) === day.format(e) ? timeOf(e) : dayHour.format(e)}`;
  const last = new Date(e.getTime() - 1);
  return day.format(s) === day.format(last) ? `${day.format(s)} (dia inteiro)` : `${day.format(s)} a ${day.format(last)}`;
}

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
          <CardHeader title="Horários de atendimento" description="Semana padrão (horário de Brasília). Vários intervalos por dia." />
          <CardBody className="space-y-4">
            {admin ? <WeekForm initial={WEEKDAYS.map((_, wd) => formatRanges(o.weekly.filter((w) => w.weekday === wd)))} /> : (
              <ul className="space-y-1.5">
                {WEEKDAYS.map((label, wd) => (
                  <li key={wd} className="flex gap-2 text-sm"><span className="w-16 shrink-0 font-medium text-ink">{label.slice(0, 3)}</span>
                    <span className="text-muted">{formatRanges(o.weekly.filter((w) => w.weekday === wd)) || "—"}</span></li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        <Card className="min-w-0">
          <CardHeader title="Bloqueios" description="Dias em que não marcamos reuniões (feriados, viagens)." />
          <CardBody className="space-y-4">
            {o.blocks.length === 0 ? <p className="text-sm text-muted">Nenhum bloqueio futuro.</p> : (
              <ul className="space-y-1.5">
                {o.blocks.map((b) => (
                  <li key={b.id} className="flex items-center justify-between gap-2 text-sm text-ink">
                    <span>{blockLabel(b.starts_at, b.ends_at)}{b.reason && ` · ${b.reason}`}</span>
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
        <CardHeader title="Horário especial por data" description="Para um dia diferente do normal (ex.: sábado de plantão, ou só à noite numa terça). Substitui a semana só nesse dia." />
        <CardBody className="space-y-4">
          {o.dateHours.length > 0 && (
            <ul className="space-y-1.5">
              {Object.entries(o.dateHours.reduce<Record<string, typeof o.dateHours>>((acc, r) => ((acc[r.day] ??= []).push(r), acc), {})).map(([d, rs]) => (
                <li key={d} className="flex items-center justify-between gap-2 text-sm text-ink">
                  <span><b>{WEEKDAYS[new Date(`${d}T12:00:00Z`).getUTCDay()].slice(0, 3)} {d.split("-").reverse().slice(0, 2).join("/")}</b> · {formatRanges(rs ?? [])}</span>
                  <form action={removeDateHoursAction}><input type="hidden" name="day" value={d} />
                    <button aria-label="Remover horário especial" className="text-muted hover:text-red-600"><Trash2 className="size-4" aria-hidden /></button></form>
                </li>
              ))}
            </ul>
          )}
          <DateHoursForm />
        </CardBody>
      </Card>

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
