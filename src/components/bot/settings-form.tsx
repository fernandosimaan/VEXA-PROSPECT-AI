"use client";

import { useActionState } from "react";
import { resumeBotAction, saveBotSettingsAction, setExtraQuotaAction } from "@/lib/bot/actions";
import type { FormState } from "@/lib/auth/validation";
import { CheckboxField, Field, FormAlert, SubmitButton, TextareaField } from "@/components/ui/form";

type S = { replies_enabled: boolean; outreach_enabled: boolean; min_score: number; daily_limit: number; notify_phones: string[]; ignore_phones: string[]; differentials: string; price_reveal_after: number; human_pause_hours: number };

export function BotSettingsForm({ s }: { s: S }) {
  const [state, action] = useActionState<FormState, FormData>(saveBotSettingsAction, {});
  const v = (k: keyof S) => state.values?.[k] ?? (Array.isArray(s[k]) ? (s[k] as string[]).join(", ") : String(s[k] ?? ""));
  return (
    <form action={action} className="space-y-4">
      {state.message && <FormAlert tone={state.ok ? "success" : "error"}>{state.message}</FormAlert>}
      <CheckboxField name="replies_enabled" label="Bot responde as conversas" defaultChecked={s.replies_enabled}
        hint="Responde quem escrever para o número do bot (texto, áudio e imagem), contorna até 2 objeções e marca reunião de 30 min no Google Meet. Só chama vocês se o cliente recusar a reunião, pedir uma pessoa ou houver problema." />
      <CheckboxField name="outreach_enabled" label="Primeira mensagem automática para leads" defaultChecked={s.outreach_enabled}
        hint="Dias úteis 9h–12h e 13h–18h, sem feriados, uma por vez a cada 10–20 min, com aquecimento (10/dia na 1ª semana, 20 na 2ª). Ao ligar, você autoriza a aprovação automática dessas mensagens." />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Nota mínima" name="min_score" inputMode="numeric" defaultValue={v("min_score")} error={state.errors?.min_score} />
        <Field label="Limite diário (após aquecimento)" name="daily_limit" inputMode="numeric" defaultValue={v("daily_limit")} error={state.errors?.daily_limit} />
        </div>
      <Field label="Bot cita a faixa de preço a partir do pedido nº" name="price_reveal_after" inputMode="numeric" defaultValue={v("price_reveal_after")} error={state.errors?.price_reveal_after}
        hint="Antes disso ele não fala valor: explica que depende do tamanho da operação e segue conversando. Faixas por serviço vêm do catálogo (cada serviço tem a sua)." />
      <Field label="Quando vocês respondem, o bot pausa por (horas)" name="human_pause_hours" inputMode="numeric" defaultValue={v("human_pause_hours")} error={state.errors?.human_pause_hours}
        hint="Vale para respostas pelo celular (no número do bot) e pelo CRM. Cada mensagem de vocês recomeça a contagem; passado esse tempo sem vocês responderem, o bot volta sozinho e responde quem estiver esperando. 'Assumir' pausa sem prazo." />
      <TextareaField label="Diferenciais da Vexa (o bot usa nos argumentos)" name="differentials" rows={5} defaultValue={v("differentials")} error={state.errors?.differentials}
        hint="Um por linha. Escreva só o que for verdade: o bot repete isso para os clientes." />
      <Field label="WhatsApps dos sócios para avisos" name="notify_phones" placeholder="5561999998888, 5561988887777" defaultValue={v("notify_phones")} error={state.errors?.notify_phones}
        hint="Separe por vírgula. Esses números recebem os avisos e nunca são abordados nem ligados a empresas." />
      <Field label="Números que o bot não responde" name="ignore_phones" placeholder="5561988887777, 5561977776666" defaultValue={v("ignore_phones")} error={state.errors?.ignore_phones}
        hint="O bot ignora mensagens e ligações desses números (os sócios acima já são ignorados). Separe por vírgula." />
      <SubmitButton pendingText="Salvando…">Salvar configuração</SubmitButton>
    </form>
  );
}

export function ExtraQuotaForm({ extra, base }: { extra: number; base: number }) {
  const [state, action] = useActionState<FormState, FormData>(setExtraQuotaAction, {});
  return (
    <form action={action} className="space-y-2">
      {state.message && <FormAlert tone={state.ok ? "success" : "error"}>{state.message}</FormAlert>}
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-40">
          <Field label="Cota extra só hoje" name="extra_quota" inputMode="numeric" defaultValue={String(extra)} error={state.errors?.extra_quota} />
        </div>
        <SubmitButton size="sm" pendingText="Salvando…">Aplicar hoje</SubmitButton>
      </div>
      <p className="text-xs text-muted">
        Limite normal de hoje: {base} (aquecimento ou limite configurado). Soma até 30 primeiros contatos a mais, só hoje; amanhã volta ao normal.
        Envios acima do aquecimento aumentam o risco de bloqueio do número; prefira subir aos poucos.
      </p>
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
