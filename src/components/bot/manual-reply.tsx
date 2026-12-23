"use client";

import { enterSubmits } from "@/lib/utils";
import { useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { sendManualMessageAction } from "@/lib/bot/actions";
import type { FormState } from "@/lib/auth/validation";
import { FormAlert, SubmitButton } from "@/components/ui/form";

/** Caixa para responder o cliente pelo CRM. Enter envia, Shift+Enter quebra linha. */
export function ManualReply({ conversationId, botActive, pauseHours = 2 }: { conversationId: string; botActive: boolean; pauseHours?: number }) {
  const [state, run] = useActionState<FormState, FormData>(sendManualMessageAction, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) ref.current?.reset(); }, [state]);
  return (
    <form ref={ref} action={run} className="space-y-2 rounded-xl border border-line bg-white p-3">
      <input type="hidden" name="id" value={conversationId} />
      {state.message && !state.ok && <FormAlert tone="error">{state.message}</FormAlert>}
      <label htmlFor="manual-text" className="sr-only">Mensagem para o cliente</label>
      <textarea id="manual-text" name="text" rows={2} maxLength={2000} required defaultValue={state.values?.text ?? ""}
        placeholder="Escreva para o cliente… (no computador, Enter envia e Shift+Enter quebra linha)"
        onKeyDown={(e) => { if (enterSubmits(e)) { e.preventDefault(); ref.current?.requestSubmit(); } }}
        className="w-full resize-y rounded-lg border border-line px-3 py-2 text-sm text-ink focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100" />
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted">{botActive ? `Ao enviar, o bot pausa e volta sozinho após ${pauseHours} h sem resposta de vocês.` : "Sai pelo número do bot. Sem custo de IA."}</p>
        <SubmitButton size="sm" pendingText="Enviando…">Enviar</SubmitButton>
      </div>
    </form>
  );
}

/** Atualiza a conversa a cada `seconds` enquanto a aba estiver visível (novas mensagens do cliente). */
export function AutoRefresh({ seconds = 8 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);
  return null;
}
