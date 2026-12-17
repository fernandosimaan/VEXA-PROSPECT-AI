"use client";

import { useActionState } from "react";
import { Radar } from "lucide-react";
import { runCampaignAction, type RunState } from "@/lib/hunter/actions";
import { FormAlert, SubmitButton } from "@/components/ui/form";

export function RunCampaignButton({ id, disabled, rerun }: { id: string; disabled?: boolean; rerun: boolean }) {
  const [state, action] = useActionState<RunState, FormData>(runCampaignAction, {});
  const s = state.summary;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      {state.message && <FormAlert tone={state.ok ? "info" : "error"}>{state.message}</FormAlert>}
      {s && (
        <FormAlert tone="success">
          <strong>{s.created} empresas novas</strong> cadastradas · {s.existing} já estavam no CRM · {s.found} resultados do Google
          {s.skipped > 0 && ` · ${s.skipped} ignoradas (fechadas ou incompletas)`} · {s.requests} {s.requests === 1 ? "requisição" : "requisições"}.
          {(s.withoutPhone > 0 || s.withoutWebsite > 0) && (
            <span className="block text-xs">Entre as novas: {s.withoutPhone} sem telefone, {s.withoutWebsite} sem site.</span>
          )}
        </FormAlert>
      )}
      <SubmitButton disabled={disabled} pendingText="Buscando no Google Maps…">
        <Radar className="size-4" aria-hidden /> {rerun ? "Executar de novo" : "Executar busca"}
      </SubmitButton>
      {rerun && <p className="text-xs text-muted">Repetir a mesma busca tende a trazer as mesmas empresas e consome cota.</p>}
    </form>
  );
}
