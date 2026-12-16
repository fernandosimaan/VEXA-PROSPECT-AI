"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import { createContactAction, updateContactAction } from "@/lib/crm/actions";
import type { FormState } from "@/lib/auth/validation";
import { Field, FormAlert, SubmitButton } from "@/components/ui/form";

type Values = { id?: string; company_id?: string; name?: string | null; position?: string | null; email?: string | null; phone?: string | null };

export function ContactForm({ mode, initial }: { mode: "create" | "edit"; initial: Values }) {
  const [state, action] = useActionState<FormState, FormData>(mode === "create" ? createContactAction : updateContactAction, {});
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok && mode === "create") formRef.current?.reset(); }, [state, mode]);
  const v = (k: keyof Values) => (state.ok ? "" : state.values?.[k]) ?? (initial[k] as string | null | undefined) ?? "";
  const e = state.errors ?? {};

  return (
    <form ref={formRef} action={action} noValidate className="space-y-4">
      {mode === "create" ? <input type="hidden" name="company_id" value={initial.company_id} /> : <input type="hidden" name="id" value={initial.id} />}
      {state.message && <FormAlert tone={state.ok ? "success" : "error"}>{state.message}</FormAlert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome *" name="name" required defaultValue={v("name")} error={e.name} />
        <Field label="Cargo" name="position" defaultValue={v("position")} error={e.position} />
        <Field label="E-mail" name="email" type="email" defaultValue={v("email")} error={e.email} />
        <Field label="Telefone" name="phone" type="tel" defaultValue={v("phone")} error={e.phone} />
      </div>
      <div className="flex items-center gap-3">
        <SubmitButton size="sm" pendingText="Salvando…">{mode === "create" ? "Adicionar contato" : "Salvar contato"}</SubmitButton>
        {mode === "edit" && <Link href={`/empresas/${initial.company_id}`} className="text-sm text-muted hover:text-ink">Cancelar</Link>}
      </div>
    </form>
  );
}
