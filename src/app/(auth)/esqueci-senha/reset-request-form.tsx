"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordResetAction } from "@/lib/auth/actions";
import type { FormState } from "@/lib/auth/validation";
import { Field, FormAlert, SubmitButton } from "@/components/ui/form";

export function ResetRequestForm() {
  const [state, action] = useActionState<FormState, FormData>(requestPasswordResetAction, {});

  return (
    <form action={action} className="space-y-4" noValidate>
      {state.message && <FormAlert tone={state.ok ? "success" : "error"}>{state.message}</FormAlert>}
      {!state.ok && (
        <>
          <Field
            label="E-mail"
            name="email"
            type="email"
            autoComplete="email"
            required
            autoFocus
            defaultValue={state.values?.email}
            error={state.errors?.email}
          />
          <SubmitButton className="w-full" pendingText="Enviando…">
            Enviar link
          </SubmitButton>
        </>
      )}
      <div className="text-center">
        <Link href="/login" className="text-sm font-medium text-brand-600 hover:text-brand-700">
          Voltar ao login
        </Link>
      </div>
    </form>
  );
}
