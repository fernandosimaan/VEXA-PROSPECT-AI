"use client";

import { useActionState } from "react";
import { Workflow } from "lucide-react";
import { testN8nAction } from "@/lib/automation/actions";
import type { FormState } from "@/lib/auth/validation";
import { FormAlert, SubmitButton } from "@/components/ui/form";

export function TestN8nButton({ disabled }: { disabled: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(testN8nAction, {});
  return (
    <form action={action} className="space-y-3">
      {state.message && <FormAlert tone={state.ok ? "success" : "error"}>{state.message}</FormAlert>}
      <SubmitButton disabled={disabled} pendingText="Chamando o n8n…"><Workflow className="size-4" aria-hidden /> Testar integração com o n8n</SubmitButton>
    </form>
  );
}
