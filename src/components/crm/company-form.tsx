"use client";

import Link from "next/link";
import { useActionState } from "react";
import { createCompanyAction, updateCompanyAction } from "@/lib/crm/actions";
import type { FormState } from "@/lib/auth/validation";
import { COMPANY_STATUS, COMPANY_STATUS_LABEL } from "@/lib/crm/validation";
import { CheckboxField, Field, FormAlert, SelectField, SubmitButton, TextareaField } from "@/components/ui/form";
import { Card, CardBody } from "@/components/ui/card";

export type CompanyFormValues = Partial<Record<
  "id" | "name" | "website" | "phone" | "email" | "instagram_url" | "address" | "city" | "state" | "segment" | "status" | "notes",
  string | null
>> & { do_not_contact?: boolean };

const statusOptions = COMPANY_STATUS.map((s) => ({ value: s, label: COMPANY_STATUS_LABEL[s] }));

export function CompanyForm({ initial, mode }: { initial?: CompanyFormValues; mode: "create" | "edit" }) {
  const [state, action] = useActionState<FormState, FormData>(
    mode === "create" ? createCompanyAction : updateCompanyAction, {},
  );
  // Após erro, mantém o que foi digitado; senão usa os dados atuais.
  const v = (k: keyof CompanyFormValues) => state.values?.[k] ?? (initial?.[k] as string | null | undefined) ?? "";
  const dnc = state.values ? state.values.do_not_contact === "on" : Boolean(initial?.do_not_contact);
  const e = state.errors ?? {};

  return (
    <form action={action} noValidate className="max-w-3xl space-y-6">
      {mode === "edit" && <input type="hidden" name="id" value={initial?.id ?? ""} />}
      {state.message && <FormAlert tone={state.values?._dup ? "info" : "error"}>{state.message}</FormAlert>}

      <Card><CardBody className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome da empresa *" name="name" required defaultValue={v("name")} error={e.name} className="sm:col-span-2" />
        <Field label="Segmento" name="segment" placeholder="Ex.: Clínica odontológica" defaultValue={v("segment")} error={e.segment} />
        <SelectField label="Status" name="status" defaultValue={v("status") || "new"} options={statusOptions} error={e.status} />
      </CardBody></Card>

      <Card><CardBody className="grid gap-4 sm:grid-cols-2">
        <Field label="Site" name="website" placeholder="empresa.com.br" defaultValue={v("website")} error={e.website} />
        <Field label="Instagram" name="instagram_url" placeholder="instagram.com/empresa" defaultValue={v("instagram_url")} error={e.instagram_url} />
        <Field label="Telefone" name="phone" type="tel" placeholder="(61) 99999-0000" defaultValue={v("phone")} error={e.phone} />
        <Field label="E-mail" name="email" type="email" defaultValue={v("email")} error={e.email} />
        <Field label="Endereço" name="address" defaultValue={v("address")} error={e.address} className="sm:col-span-2" />
        <Field label="Cidade" name="city" defaultValue={v("city")} error={e.city} />
        <Field label="UF" name="state" maxLength={2} placeholder="DF" defaultValue={v("state")} error={e.state} />
      </CardBody></Card>

      <Card><CardBody className="space-y-4">
        <TextareaField label="Observações" name="notes" defaultValue={v("notes")} error={e.notes} />
        <CheckboxField label="Não contatar" name="do_not_contact" defaultChecked={dnc}
          hint="A empresa pediu para não ser contatada. Bloqueia aprovação e envio de abordagens." />
        {state.values?._dup && (
          <CheckboxField label="Salvar mesmo assim" name="confirm_duplicate"
            hint="Confirme que não é a mesma empresa já cadastrada." />
        )}
      </CardBody></Card>

      <div className="flex items-center gap-3">
        <SubmitButton pendingText="Salvando…">{mode === "create" ? "Cadastrar empresa" : "Salvar alterações"}</SubmitButton>
        <Link href={mode === "edit" && initial?.id ? `/empresas/${initial.id}` : "/empresas"} className="text-sm text-muted hover:text-ink">Cancelar</Link>
      </div>
    </form>
  );
}
