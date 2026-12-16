"use client";

import Link from "next/link";
import { useActionState } from "react";
import { confirmOtpAction } from "@/lib/auth/actions";
import type { FormState } from "@/lib/auth/validation";
import { FormAlert, SubmitButton } from "@/components/ui/form";

export function ConfirmForm({ tokenHash, type, next }: { tokenHash: string; type: string; next: string }) {
  const [state, action] = useActionState<FormState, FormData>(confirmOtpAction, {});

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token_hash" value={tokenHash} />
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="next" value={next} />
      {state.message ? (
        <>
          <FormAlert>{state.message}</FormAlert>
          <div className="text-center">
            <Link href="/login" className="text-sm font-medium text-brand-600 hover:text-brand-700">
              Ir para o login
            </Link>
          </div>
        </>
      ) : (
        <SubmitButton className="w-full" pendingText="Validando…">
          Continuar
        </SubmitButton>
      )}
    </form>
  );
}
