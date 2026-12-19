"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/auth/validation";
import {
  addAvailabilityAction, addBlockAction, bookMeetingAction, cancelMeetingAction, disconnectGoogleAction, saveAgendaRulesAction,
} from "@/lib/agenda/actions";
import { Field, FormAlert, SelectField, SubmitButton, TextareaField } from "@/components/ui/form";

export const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

function useForm(action: (p: FormState, fd: FormData) => Promise<FormState>) {
  const [state, run] = useActionState<FormState, FormData>(action, {});
  return { state, run, v: (k: string, d = "") => state.values?.[k] ?? d, e: (k: string) => state.errors?.[k] };
}
const Alert = ({ s }: { s: FormState }) => (s.message ? <FormAlert tone={s.ok ? "success" : "error"}>{s.message}</FormAlert> : null);

export function RulesForm({ r }: { r: { meeting_minutes: number; buffer_minutes: number; min_notice_hours: number; horizon_days: number } }) {
  const { state, run, v, e } = useForm(saveAgendaRulesAction);
  return (
    <form action={run} className="space-y-4">
      <Alert s={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Duração (min)" name="meeting_minutes" inputMode="numeric" defaultValue={v("meeting_minutes", String(r.meeting_minutes))} error={e("meeting_minutes")} />
        <Field label="Intervalo entre reuniões (min)" name="buffer_minutes" inputMode="numeric" defaultValue={v("buffer_minutes", String(r.buffer_minutes))} error={e("buffer_minutes")} />
        <Field label="Antecedência mínima (horas)" name="min_notice_hours" inputMode="numeric" defaultValue={v("min_notice_hours", String(r.min_notice_hours))} error={e("min_notice_hours")} />
        <Field label="Até quantos dias à frente" name="horizon_days" inputMode="numeric" defaultValue={v("horizon_days", String(r.horizon_days))} error={e("horizon_days")} />
      </div>
      <SubmitButton pendingText="Salvando…">Salvar regras</SubmitButton>
    </form>
  );
}

export function AvailabilityForm() {
  const { state, run, v, e } = useForm(addAvailabilityAction);
  return (
    <form action={run} className="space-y-3">
      <Alert s={state} />
      <div className="grid gap-3 sm:grid-cols-4 sm:items-end">
        <SelectField label="Dia" name="weekday" defaultValue={v("weekday", "1")} options={WEEKDAYS.map((l, i) => ({ value: String(i), label: l }))} />
        <Field label="Início" name="start_time" type="time" defaultValue={v("start_time", "09:00")} error={e("start_time")} />
        <Field label="Fim" name="end_time" type="time" defaultValue={v("end_time", "12:00")} error={e("end_time")} />
        <SubmitButton size="md" pendingText="…">Adicionar</SubmitButton>
      </div>
    </form>
  );
}

export function BlockForm() {
  const { state, run, v, e } = useForm(addBlockAction);
  return (
    <form action={run} className="space-y-3">
      <Alert s={state} />
      <div className="grid gap-3 sm:grid-cols-4 sm:items-end">
        <Field label="De" name="from" type="date" defaultValue={v("from")} error={e("from")} required />
        <Field label="Até (opcional)" name="to" type="date" defaultValue={v("to")} error={e("to")} />
        <Field label="Motivo" name="reason" placeholder="Feriado, viagem…" defaultValue={v("reason")} />
        <SubmitButton size="md" pendingText="…">Bloquear</SubmitButton>
      </div>
    </form>
  );
}

export function BookForm({ slots }: { slots: { value: string; label: string }[] }) {
  const { state, run, v, e } = useForm(bookMeetingAction);
  if (slots.length === 0) return <p className="text-sm text-muted">Nenhum horário livre no período configurado.</p>;
  return (
    <form action={run} className="space-y-3">
      <Alert s={state} />
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField label="Horário" name="slot" defaultValue={v("slot", slots[0].value)} options={slots} error={e("slot")} />
        <Field label="Título" name="title" placeholder="Reunião Vexa × Empresa" defaultValue={v("title")} error={e("title")} required />
        <Field label="Contato (opcional)" name="contact_name" defaultValue={v("contact_name")} />
        <Field label="WhatsApp (opcional)" name="phone" placeholder="5561999998888" defaultValue={v("phone")} error={e("phone")} />
      </div>
      <TextareaField label="Observações (opcional)" name="notes" rows={2} defaultValue={v("notes")} />
      <SubmitButton pendingText="Marcando…">Marcar com Google Meet</SubmitButton>
    </form>
  );
}

export function CancelMeetingButton({ id }: { id: string }) {
  const { state, run } = useForm(cancelMeetingAction);
  return (
    <form action={run} className="inline-flex items-center gap-2"
      onSubmit={(ev) => { if (!confirm("Cancelar esta reunião e remover do Google Agenda?")) ev.preventDefault(); }}>
      <input type="hidden" name="id" value={id} />
      <SubmitButton size="sm" variant="secondary" pendingText="…">Cancelar</SubmitButton>
      {state.message && !state.ok && <span className="text-xs text-red-600">{state.message}</span>}
    </form>
  );
}

export function DisconnectGoogleButton() {
  const { state, run } = useForm(disconnectGoogleAction);
  return (
    <form action={run} className="inline-flex items-center gap-2"
      onSubmit={(ev) => { if (!confirm("Desconectar o Google Agenda? O bot deixa de marcar reuniões até conectar de novo.")) ev.preventDefault(); }}>
      <SubmitButton size="sm" variant="secondary" pendingText="…">Desconectar</SubmitButton>
      {state.message && <span className="text-xs text-muted">{state.message}</span>}
    </form>
  );
}
