"use client";

import { useActionState } from "react";
import { Zap } from "lucide-react";
import { saveAiBudgetAction, testAiAction } from "@/lib/ai/actions";
import type { FormState } from "@/lib/auth/validation";
import { Field, FormAlert, SubmitButton } from "@/components/ui/form";

export function AiBudgetForm({ month, day }: { month: number; day: number | null }) {
  const [state, action] = useActionState<FormState, FormData>(saveAiBudgetAction, {});
  const v = (k: string, d: string) => state.values?.[k] ?? d;
  return (
    <form action={action} className="space-y-4">
      {state.message && <FormAlert tone={state.ok ? "success" : "error"}>{state.message}</FormAlert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Limite mensal (US$) *" name="month_limit" inputMode="decimal" defaultValue={v("month_limit", String(month))} error={state.errors?.month_limit} />
        <Field label="Limite diário (US$)" name="day_limit" inputMode="decimal" placeholder="sem limite" defaultValue={v("day_limit", day === null ? "" : String(day))}
          error={state.errors?.day_limit} hint="Opcional. Evita gastar o mês inteiro em um dia." />
      </div>
      <SubmitButton pendingText="Salvando…">Salvar orçamento</SubmitButton>
    </form>
  );
}

export function AiTestButton({ disabled }: { disabled: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(testAiAction, {});
  return (
    <form action={action} className="space-y-3">
      {state.message && <FormAlert tone={state.ok ? "success" : "error"}>{state.message}</FormAlert>}
      <SubmitButton disabled={disabled} pendingText="Consultando o Claude…"><Zap className="size-4" aria-hidden /> Testar conexão</SubmitButton>
      <p className="text-xs text-muted">Faz uma chamada real e mínima (fração de centavo), registrada no histórico abaixo.</p>
    </form>
  );
}
