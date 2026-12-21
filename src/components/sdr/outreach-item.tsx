"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Check, Copy, ExternalLink, Mail, MessageCircle, RotateCcw, Send, X } from "lucide-react";
import { decideOutreachAction, saveOutreachAction, sendOutreachAction } from "@/lib/sdr/actions";
import type { FormState } from "@/lib/auth/validation";
import { CHANNEL_LABEL, OUTREACH_STATUS, OUTREACH_TONE, mailtoLink, whatsappLink, type Channel, type OutreachStatus } from "@/lib/sdr/sdr";
import type { OutreachRow } from "@/lib/sdr/queries";
import { Badge } from "@/components/ui/badge";
import { FormAlert, SubmitButton } from "@/components/ui/form";

const dt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
const box = "block w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30";
const linkBtn = "inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-white px-3 text-sm font-medium text-ink hover:bg-brand-50";

export function OutreachItem({ m, phone, email, showCompany }: { m: OutreachRow; phone: string | null; email: string | null; showCompany?: boolean }) {
  const [saveState, save] = useActionState<FormState, FormData>(saveOutreachAction, {});
  const [decState, decide] = useActionState<FormState, FormData>(decideOutreachAction, {});
  const [sendState, send] = useActionState<FormState, FormData>(sendOutreachAction, {});
  const [copied, setCopied] = useState(false);
  const status = m.status as OutreachStatus;
  const channel = m.channel as Channel;
  const editable = status === "draft" || status === "approved";
  const state = sendState.message ? sendState : decState.message ? decState : saveState;

  const copy = async () => {
    try { await navigator.clipboard.writeText(m.subject ? `${m.subject}\n\n${m.content}` : m.content); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* sem permissão */ }
  };
  const decision = (value: string, label: React.ReactNode, variant: "primary" | "secondary" | "danger" = "secondary") => (
    <form action={decide}>
      <input type="hidden" name="id" value={m.id} />
      <input type="hidden" name="decision" value={value} />
      <SubmitButton size="sm" variant={variant} pendingText="…">{label}</SubmitButton>
    </form>
  );

  return (
    <div className="space-y-3 rounded-xl border border-line bg-white p-4">
      <div className="flex flex-wrap items-center gap-2">
        {showCompany && m.company && <Link href={`/empresas/${m.company_id}`} className="font-medium text-ink hover:text-brand-600">{m.company.name}</Link>}
        {showCompany && m.company?.lead_score != null && <Badge>Nota {m.company.lead_score}</Badge>}
        <Badge tone="neutral">{CHANNEL_LABEL[channel] ?? m.channel}</Badge>
        <Badge tone={OUTREACH_TONE[status]}>{OUTREACH_STATUS[status]}</Badge>
        {m.service && <span className="text-xs text-muted">Serviço: {m.service.name}</span>}
        <span className="ml-auto text-xs text-muted">{dt.format(new Date(m.sent_at ?? m.approved_at ?? m.created_at))}</span>
      </div>

      {state.message && <FormAlert tone={state.ok ? "success" : "error"}>{state.message}</FormAlert>}
      {m.warnings.length > 0 && editable && <FormAlert tone="info">{m.warnings.join(" ")}</FormAlert>}
      {m.company?.do_not_contact && <FormAlert tone="error">Empresa marcada como “não contatar”.</FormAlert>}

      {editable ? (
        <form action={save} className="space-y-2">
          <input type="hidden" name="id" value={m.id} />
          {channel === "email" && <input name="subject" defaultValue={m.subject ?? ""} placeholder="Assunto" aria-label="Assunto" className={`${box} h-10`} />}
          {channel !== "email" && <input type="hidden" name="subject" value="" />}
          <textarea name="content" defaultValue={m.content} rows={channel === "whatsapp" ? 5 : 8} aria-label="Mensagem" className={box} />
          {saveState.errors?.content && <p className="text-xs text-red-600">{saveState.errors.content}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <SubmitButton size="sm" variant="secondary" pendingText="Salvando…">Salvar texto</SubmitButton>
            <span className="text-xs text-muted">{status === "approved" ? "Editar volta para rascunho." : "Edite à vontade antes de aprovar."}</span>
          </div>
        </form>
      ) : (
        <div className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm text-ink">{m.subject && <p className="mb-2 font-medium">{m.subject}</p>}{m.content}</div>
      )}

      <div className="flex flex-wrap gap-2">
        {status === "draft" && <>{decision("approve", <><Check className="size-4" aria-hidden /> Aprovar</>, "primary")}{decision("reject", <><X className="size-4" aria-hidden /> Descartar</>)}</>}
        {status === "approved" && (
          <>
            {channel === "whatsapp" && phone && !m.company?.do_not_contact && (
              <form action={send}>
                <input type="hidden" name="id" value={m.id} />
                <SubmitButton size="sm" variant="primary" pendingText="Enviando…"><Send className="size-4" aria-hidden /> Enviar pelo WhatsApp do bot</SubmitButton>
              </form>
            )}
            {channel === "whatsapp" && sendState.errors?.confirm && (
              <form action={send}>
                <input type="hidden" name="id" value={m.id} />
                <input type="hidden" name="force" value="1" />
                <SubmitButton size="sm" variant="danger" pendingText="Enviando…">Enviar mesmo assim</SubmitButton>
              </form>
            )}
            {channel === "whatsapp" && phone && <a href={whatsappLink(phone, m.content)} target="_blank" rel="noopener noreferrer" className={linkBtn}><MessageCircle className="size-4" aria-hidden /> Abrir no meu WhatsApp <ExternalLink className="size-3" aria-hidden /></a>}
            {channel === "email" && email && <a href={mailtoLink(email, m.subject ?? "", m.content)} className={linkBtn}><Mail className="size-4" aria-hidden /> Abrir no e-mail</a>}
            <button type="button" onClick={copy} className={linkBtn}><Copy className="size-4" aria-hidden /> {copied ? "Copiado!" : "Copiar"}</button>
            {decision("sent", <><Check className="size-4" aria-hidden /> {channel === "whatsapp" ? "Já enviei por fora" : "Marcar como enviada"}</>, channel === "whatsapp" ? "secondary" : "primary")}
            {channel === "whatsapp" && decision("no_whatsapp", <><X className="size-4" aria-hidden /> Número sem WhatsApp</>)}
            {decision("reopen", <><RotateCcw className="size-4" aria-hidden /> Voltar a rascunho</>)}
          </>
        )}
        {status === "rejected" && decision("reopen", <><RotateCcw className="size-4" aria-hidden /> Reabrir</>)}
      </div>
      {status === "rejected" && m.rejected_reason && <p className="text-xs text-muted">Motivo: {m.rejected_reason}</p>}

      {(m.diagnosis || m.qualification_questions.length > 0 || m.next_action) && (
        <details className="rounded-lg bg-slate-50 p-3 text-sm">
          <summary className="cursor-pointer font-medium text-ink">Diagnóstico, perguntas de qualificação e próximo passo</summary>
          {m.diagnosis && <p className="mt-2 text-ink">{m.diagnosis}</p>}
          {m.qualification_questions.length > 0 && <ol className="mt-2 list-decimal space-y-1 pl-5 text-ink">{m.qualification_questions.map((q, i) => <li key={i}>{q}</li>)}</ol>}
          {m.next_action && <p className="mt-2 text-muted"><span className="font-medium text-ink">Próximo passo:</span> {m.next_action}</p>}
        </details>
      )}
    </div>
  );
}
