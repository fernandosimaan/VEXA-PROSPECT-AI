import type { Metadata } from "next";
import { formatSlot } from "@/lib/agenda/slots";
import { CONV_STATUS, INTEREST_LABEL } from "@/lib/bot/labels";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { CheckCircle2, CircleDashed } from "lucide-react";
import { getCurrentUser, isAdmin } from "@/lib/auth/user";
import { getBotOverview } from "@/lib/bot/queries";
import { uazConfigured } from "@/lib/bot/uazapi";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { FormAlert } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { BotSettingsForm, ResumeButton, ExtraQuotaForm } from "@/components/bot/settings-form";

export const metadata: Metadata = { title: "Bot WhatsApp" };

const INTEREST = INTEREST_LABEL;
const dt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export default function BotPage() {
  return (
    <>
      <PageHeader title="Bot WhatsApp" description="Assistente virtual da Vexa (Gemini) no número dedicado do Orkesio. Começa desligado." />
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}><Content /></Suspense>
    </>
  );
}

async function Content() {
  await connection();
  const user = await getCurrentUser();
  const o = await getBotOverview();
  const admin = isAdmin(user);
  const checks = [
    { label: "Número no Orkesio (UAZAPI_BASE_URL e UAZAPI_INSTANCE_TOKEN)", ok: uazConfigured() },
    { label: `WhatsApp conectado — ${o.whatsapp.detail}`, ok: o.whatsapp.connected },
    { label: `Gemini (GEMINI_API_KEY) — plano ${o.geminiTier === "free" ? "gratuito" : "pago"}`, ok: o.gemini },
    { label: "WhatsApp dos sócios para avisos", ok: (o.settings.notify_phones?.length ?? 0) > 0 },
  ];

  return (
    <div className="max-w-5xl space-y-6">
      {o.settings.paused_reason && (
        <FormAlert tone="error">Envios automáticos pausados: {o.settings.paused_reason}{admin && <span className="mt-2 block"><ResumeButton /></span>}</FormAlert>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader title="Situação" description={`Hoje: ${o.sentToday} de ${o.limitToday} primeiros contatos pelo número do bot (automáticos + enviados pelo CRM).`} />
          <CardBody>
            <ul className="space-y-2">
              {checks.map((c) => (
                <li key={c.label} className="flex items-center gap-2 text-sm text-ink">
                  {c.ok ? <CheckCircle2 className="size-4 shrink-0 text-emerald-600" aria-label="ok" /> : <CircleDashed className="size-4 shrink-0 text-slate-400" aria-label="pendente" />} {c.label}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted">
              Respostas: <b>{o.settings.replies_enabled ? "ligadas" : "desligadas"}</b> · Envios automáticos: <b>{o.settings.outreach_enabled ? "ligados" : "desligados"}</b>
              {o.settings.warmup_started_on && ` · aquecimento desde ${o.settings.warmup_started_on.split("-").reverse().join("/")}`}
              {o.extraToday > 0 && ` · cota extra hoje: +${o.extraToday}`}
            </p>
            {admin && <div className="mt-4 border-t border-line pt-4"><ExtraQuotaForm extra={o.extraToday} base={o.baseLimitToday} /></div>}
          </CardBody>
        </Card>
        <Card className="min-w-0">
          <CardHeader title="Configuração" description={admin ? "Só administradores alteram." : "Somente leitura."} />
          <CardBody>{admin ? <BotSettingsForm s={o.settings} /> : <p className="text-sm text-muted">Peça a um administrador para alterar.</p>}</CardBody>
        </Card>
      </div>

      <Card className="min-w-0">
        <CardHeader title={`Conversas (${o.conversations.length})`} description="As mais recentes primeiro. “Com você” = o bot parou de responder e espera você assumir." />
        <CardBody>
          {o.conversations.length === 0 ? <p className="text-sm text-muted">Nenhuma conversa ainda.</p> : (
            <ul className="divide-y divide-line">
              {o.conversations.map((c) => {
                const st = CONV_STATUS[c.status] ?? CONV_STATUS.bot;
                return (
                  <li key={c.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={`/bot/${c.id}`} className="font-medium text-ink hover:text-brand-600">{c.company?.name ?? `+${c.phone}`}</Link>
                        <Badge tone={st.tone}>{st.label}</Badge>
                        {c.interest && <span className="text-xs text-muted">interesse {INTEREST[c.interest] ?? c.interest}</span>}
                      </div>
                      {(c.handoff_reason && c.status === "human") && <p className="mt-0.5 text-xs text-amber-700">{c.handoff_reason}{c.bot_paused_until && new Date(c.bot_paused_until) > new Date() ? ` · o bot volta em ${formatSlot(new Date(c.bot_paused_until))}` : ""}</p>}
                      {(c.resume_at && c.status === "bot") && <p className="mt-0.5 text-xs text-brand-700">Pediu para conversar depois · o bot volta em {formatSlot(new Date(c.resume_at)).split(" às ")[0]}</p>}
                      {c.summary && <p className="mt-0.5 line-clamp-2 text-sm text-muted">{c.summary}</p>}
                    </div>
                    <span className="text-xs text-muted">{dt.format(new Date(c.updated_at))}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
