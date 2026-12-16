"use client";

import { useActionState } from "react";
import { updatePasswordAction } from "@/lib/auth/actions";
import { PASSWORD_MIN, type FormState } from "@/lib/auth/validation";
import { Field, FormAlert, SubmitButton } from "@/components/ui/form";

export function PasswordForm() {
  const [state, action] = useActionState<FormState, FormData>(updatePasswordAction, {});

  return (
    <form action={action} className="space-y-4" noValidate>
      {state.message && <FormAlert>{state.message}</FormAlert>}
      <Field
        label="Nova senha"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN}
        hint={`Mínimo de ${PASSWORD_MIN} caracteres.`}
        error={state.errors?.password}
      />
      <Field
        label="Confirmar senha"
        name="confirm"
        type="password"
        autoComplete="new-password"
        required
        error={state.errors?.confirm}
      />
      <SubmitButton className="w-full" pendingText="Salvando…">
        Salvar senha e entrar
      </SubmitButton>
    </form>
  );
}
