"use client";

import { useActionState } from "react";
import { PenLine } from "lucide-react";
import { generateOutreachAction } from "@/lib/sdr/actions";
import type { FormState } from "@/lib/auth/validation";
import { CHANNEL_LABEL, type Channel } from "@/lib/sdr/sdr";
import { FormAlert, SubmitButton } from "@/components/ui/form";

export function GenerateOutreachForm({ companyId, suggested, disabled, hint }: { companyId: string; suggested: Channel; disabled?: boolean; hint?: string }) {
  const [state, action] = useActionState<FormState, FormData>(generateOutreachAction, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="company_id" value={companyId} />
      {state.message && <FormAlert tone={state.ok ? "success" : "error"}>{state.message}</FormAlert>}
      <div className="flex flex-wrap items-center gap-2">
        <select name="channel" defaultValue={suggested} aria-label="Canal" className="h-10 rounded-lg border border-line bg-white px-3 text-sm text-ink shadow-sm">
          {(Object.keys(CHANNEL_LABEL) as Channel[]).map((c) => <option key={c} value={c}>{CHANNEL_LABEL[c]}{c === suggested ? " (sugerido)" : ""}</option>)}
        </select>
        <SubmitButton disabled={disabled} pendingText="Escrevendo a abordagem…"><PenLine className="size-4" aria-hidden /> Gerar abordagem</SubmitButton>
      </div>
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </form>
  );
}
