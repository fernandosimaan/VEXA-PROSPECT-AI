"use client";

import { useActionState } from "react";
import { ListPlus } from "lucide-react";
import { createFollowupTasksAction } from "@/lib/reports/actions";
import type { FormState } from "@/lib/auth/validation";
import { SubmitButton } from "@/components/ui/form";

export function CreateTaskButton({ suggestionKey, label = "Criar tarefa", variant = "secondary" }: { suggestionKey: string; label?: string; variant?: "primary" | "secondary" }) {
  const [state, action] = useActionState<FormState, FormData>(createFollowupTasksAction, {});
  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <input type="hidden" name="key" value={suggestionKey} />
      <SubmitButton size="sm" variant={variant} pendingText="Criando…"><ListPlus className="size-4" aria-hidden /> {label}</SubmitButton>
      {state.message && <p className={`text-xs ${state.ok ? "text-emerald-700" : "text-red-600"}`}>{state.message}</p>}
    </form>
  );
}
