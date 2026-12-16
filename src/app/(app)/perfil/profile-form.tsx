"use client";

import { useActionState } from "react";
import { updateProfileAction } from "@/lib/auth/actions";
import type { FormState } from "@/lib/auth/validation";
import { Field, FormAlert, SubmitButton } from "@/components/ui/form";

export function ProfileForm({ fullName }: { fullName: string }) {
  const [state, action] = useActionState<FormState, FormData>(updateProfileAction, {});

  return (
    <form action={action} className="space-y-4" noValidate>
      {state.message && <FormAlert tone={state.ok ? "success" : "error"}>{state.message}</FormAlert>}
      <Field
        label="Nome completo"
        name="fullName"
        autoComplete="name"
        required
        defaultValue={state.values?.fullName ?? fullName}
        error={state.errors?.fullName}
      />
      <SubmitButton pendingText="Salvando…">Salvar</SubmitButton>
    </form>
  );
}
