"use client";

import { useActionState } from "react";
import { resumeBotAction, saveBotSettingsAction } from "@/lib/bot/actions";
import type { FormState } from "@/lib/auth/validation";
import { CheckboxField, Field, FormAlert, SubmitButton } from "@/components/ui/form";

type S = { replies_enabled: boolean; outreach_enabled: boolean; min_score: number; daily_limit: number; owner_phone: string | null };

export function BotSettingsForm({ s }: { s: S }) {
  const [state, action] = useActionState<FormState, FormData>(saveBotSettingsAction, {});
  const v = (k: keyof S) => state.values?.[k] ?? String(s[k] ?? "");
  return (
    <form action={action} className="space-y-4">
      {state.message && <FormAlert tone={state.ok ? "success" : "error"}>{state.message}</FormAlert>}
      <CheckboxField name="replies_enabled" label="Bot responde as conversas" defaultChecked={s.replies_enabled}
        hint="Responde quem escrever para o número do bot (texto, áudio e imagem), transfere para você quando falar de preço/negociação." />
      <CheckboxField name="outreach_enabled" label="Primeira mensagem automática para leads" defaultChecked={s.outreach_enabled}
        hint="Dias úteis 9h–12h e 13h–18h, uma por vez a cada 4–12 min, com aquecimento (10/dia na 1ª semana, 20 na 2ª). Ao ligar, você autoriza a aprovação automática dessas mensagens." />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Nota mínima" name="min_score" inputMode="numeric" defaultValue={v("min_score")} error={state.errors?.min_score} />
        <Field label="Limite diário (após aquecimento)" name="daily_limit" inputMode="numeric" defaultValue={v("daily_limit")} error={state.errors?.daily_limit} />
        <Field label="Seu WhatsApp para avisos" name="owner_phone" placeholder="5561999998888" defaultValue={v("owner_phone")} error={state.errors?.owner_phone} />
      </div>
      <SubmitButton pendingText="Salvando…">Salvar configuração</SubmitButton>
    </form>
  );
}

export function ResumeButton() {
  const [state, action] = useActionState<FormState, FormData>(resumeBotAction, {});
  return (
    <form action={action} className="flex items-center gap-3">
      <SubmitButton size="sm" pendingText="…">Retomar envios</SubmitButton>
      {state.message && <span className="text-xs text-muted">{state.message}</span>}
    </form>
  );
}
