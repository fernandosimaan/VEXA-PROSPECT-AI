"use client";

import { useActionState, useEffect, useRef } from "react";
import type { FormState } from "@/lib/auth/validation";
import { saveDealAction, saveProposalAction, saveTaskAction } from "@/lib/crm/pipeline-actions";
import { PRIORITY, PROPOSAL_STATUS, STAGES } from "@/lib/crm/pipeline";
import { Field, FormAlert, SelectField, SubmitButton, TextareaField } from "@/components/ui/form";

type Opt = { id: string; name: string };
type Vals = Record<string, string | null | undefined>;
const opts = (list: Opt[], empty: string) => [{ value: "", label: empty }, ...list.map((o) => ({ value: o.id, label: o.name }))];

function useForm(action: (s: FormState, fd: FormData) => Promise<FormState>, reset: boolean) {
  const [state, formAction] = useActionState<FormState, FormData>(action, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok && reset) ref.current?.reset(); }, [state, reset]);
  return { state, formAction, ref };
}
const valueOf = (state: FormState, initial: Vals) => (k: string) => (state.ok ? undefined : state.values?.[k]) ?? initial[k] ?? "";

export function DealForm({ initial, services, contacts, team, next, focusLost, companies }: {
  initial: Vals; services: Opt[]; contacts: Opt[]; team: Opt[]; next?: string; focusLost?: boolean; companies?: Opt[];
}) {
  const editing = Boolean(initial.id);
  const { state, formAction, ref } = useForm(saveDealAction, !editing);
  const v = valueOf(state, initial);
  const e = state.errors ?? {};
  return (
    <form ref={ref} action={formAction} noValidate className="space-y-4">
      {companies ? (
        <SelectField label="Empresa *" name="company_id" defaultValue={v("company_id")} options={opts(companies, "— Selecione a empresa —")} error={e.company_id} />
      ) : (
        <input type="hidden" name="company_id" value={initial.company_id ?? ""} />
      )}
      {editing && <input type="hidden" name="id" value={initial.id ?? ""} />}
      {next && <input type="hidden" name="next" value={next} />}
      {state.message && <FormAlert tone={state.ok ? "success" : "error"}>{state.message}</FormAlert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Etapa" name="stage" defaultValue={v("stage") || "new_lead"} options={STAGES.map((s) => ({ value: s.id, label: s.label }))} error={e.stage} />
        <SelectField label="Serviço" name="service_id" defaultValue={v("service_id")} options={opts(services, "— Não definido —")} error={e.service_id} />
        <Field label="Valor estimado (R$)" name="estimated_value" inputMode="decimal" placeholder="1.500,00" defaultValue={v("estimated_value")} error={e.estimated_value} />
        <Field label="Probabilidade (%)" name="probability" type="number" min={0} max={100} defaultValue={v("probability")} error={e.probability} />
        <Field label="Previsão de fechamento" name="expected_close_date" type="date" defaultValue={v("expected_close_date")} error={e.expected_close_date} />
        <SelectField label="Responsável" name="responsible_user" defaultValue={v("responsible_user")} options={opts(team, editing ? "— Sem responsável —" : "Eu")} error={e.responsible_user} />
        <SelectField label="Contato" name="contact_id" defaultValue={v("contact_id")} options={opts(contacts, "— Nenhum —")} error={e.contact_id} />
        <Field label="Motivo da perda" name="lost_reason" placeholder="Obrigatório se a etapa for “Perdido”" defaultValue={v("lost_reason")} error={e.lost_reason} autoFocus={focusLost} />
      </div>
      <SubmitButton size="sm" pendingText="Salvando…">{editing ? "Salvar oportunidade" : "Criar oportunidade"}</SubmitButton>
    </form>
  );
}

export function TaskForm({ initial, team, deals, next }: { initial: Vals; team: Opt[]; deals?: Opt[]; next?: string }) {
  const editing = Boolean(initial.id);
  const { state, formAction, ref } = useForm(saveTaskAction, !editing);
  const v = valueOf(state, initial);
  const e = state.errors ?? {};
  return (
    <form ref={ref} action={formAction} noValidate className="space-y-4">
      <input type="hidden" name="company_id" value={initial.company_id ?? ""} />
      {editing && <input type="hidden" name="id" value={initial.id ?? ""} />}
      {next && <input type="hidden" name="next" value={next} />}
      {!deals && <input type="hidden" name="deal_id" value={initial.deal_id ?? ""} />}
      {state.message && <FormAlert tone={state.ok ? "success" : "error"}>{state.message}</FormAlert>}
      <Field label="Tarefa *" name="title" placeholder="Ex.: Ligar para apresentar a proposta" defaultValue={v("title")} error={e.title} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Vencimento" name="due_date" type="date" defaultValue={v("due_date")} error={e.due_date} />
        <SelectField label="Prioridade" name="priority" defaultValue={v("priority") || "medium"} options={Object.entries(PRIORITY).map(([value, label]) => ({ value, label }))} error={e.priority} />
        <SelectField label="Responsável" name="assigned_to" defaultValue={v("assigned_to")} options={opts(team, editing ? "— Ninguém —" : "Eu")} error={e.assigned_to} />
      </div>
      {deals && deals.length > 0 && (
        <SelectField label="Oportunidade" name="deal_id" defaultValue={v("deal_id")} options={opts(deals, "— Nenhuma —")} error={e.deal_id} />
      )}
      <TextareaField label="Detalhes" name="description" rows={2} defaultValue={v("description")} error={e.description} />
      <SubmitButton size="sm" pendingText="Salvando…">{editing ? "Salvar tarefa" : "Criar tarefa"}</SubmitButton>
    </form>
  );
}

export function ProposalForm({ initial, services, deals, next }: { initial: Vals; services: Opt[]; deals: Opt[]; next?: string }) {
  const editing = Boolean(initial.id);
  const { state, formAction, ref } = useForm(saveProposalAction, !editing);
  const v = valueOf(state, initial);
  const e = state.errors ?? {};
  return (
    <form ref={ref} action={formAction} noValidate className="space-y-4">
      <input type="hidden" name="company_id" value={initial.company_id ?? ""} />
      {editing && <input type="hidden" name="id" value={initial.id ?? ""} />}
      {next && <input type="hidden" name="next" value={next} />}
      {state.message && <FormAlert tone={state.ok ? "success" : "error"}>{state.message}</FormAlert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Valor (R$) *" name="value" inputMode="decimal" placeholder="3.000,00" defaultValue={v("value")} error={e.value} />
        <SelectField label="Status" name="status" defaultValue={v("status") || "draft"} options={Object.entries(PROPOSAL_STATUS).map(([value, label]) => ({ value, label }))} error={e.status}
          hint="“Enviada” registra a data de envio e atualiza a oportunidade." />
        <SelectField label="Serviço" name="service_id" defaultValue={v("service_id")} options={opts(services, "— Não definido —")} error={e.service_id} />
        <SelectField label="Oportunidade" name="deal_id" defaultValue={v("deal_id")} options={opts(deals, "— Nenhuma —")} error={e.deal_id} />
        <Field label="Válida até" name="valid_until" type="date" defaultValue={v("valid_until")} error={e.valid_until} />
      </div>
      <TextareaField label="Observações" name="notes" rows={2} defaultValue={v("notes")} error={e.notes} />
      <SubmitButton size="sm" pendingText="Salvando…">{editing ? "Salvar proposta" : "Registrar proposta"}</SubmitButton>
    </form>
  );
}
