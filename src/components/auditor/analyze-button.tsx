"use client";

import { useActionState } from "react";
import { RefreshCw, Sparkles } from "lucide-react";
import { analyzeCompanyAction } from "@/lib/auditor/actions";
import type { FormState } from "@/lib/auth/validation";
import { FormAlert, SubmitButton } from "@/components/ui/form";

export function AnalyzeButton({ id, analyzed, disabled }: { id: string; analyzed: boolean; disabled?: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(analyzeCompanyAction, {});
  return (
    <div className="space-y-3">
      {state.message && <FormAlert tone={state.ok ? "success" : "error"}>{state.message}</FormAlert>}
      <div className="flex flex-wrap gap-2">
        <form action={action}>
          <input type="hidden" name="id" value={id} />
          <SubmitButton disabled={disabled} pendingText="Lendo o site e analisando… (até 1 min)">
            <Sparkles className="size-4" aria-hidden /> {analyzed ? "Atualizar análise" : "Analisar com IA"}
          </SubmitButton>
        </form>
        {analyzed && (
          <form action={action}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="force" value="1" />
            <SubmitButton variant="secondary" disabled={disabled} pendingText="Refazendo…">
              <RefreshCw className="size-4" aria-hidden /> Refazer
            </SubmitButton>
          </form>
        )}
      </div>
    </div>
  );
}
