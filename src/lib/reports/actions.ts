"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getActionUser } from "@/lib/auth/user";
import type { FormState } from "@/lib/auth/validation";
import { isSuggestionKey, taskFromSuggestion, type Suggestion } from "@/lib/reports/rules";

/** Cria tarefa(s) a partir das sugestões calculadas no banco (nunca de dados vindos do navegador). */
export async function createFollowupTasksAction(_p: FormState, fd: FormData): Promise<FormState> {
  const user = await getActionUser();
  if (!user) return { message: "Sua sessão expirou. Entre novamente." };
  const key = String(fd.get("key") ?? "");
  const all = key === "all";
  if (!all && !isSuggestionKey(key)) return { message: "Sugestão inválida." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("followup_suggestions");
  if (error) return { message: "Não foi possível calcular as sugestões." };
  const chosen = ((data ?? []) as Suggestion[]).filter((s) => all || s.key === key);
  if (chosen.length === 0) return { ok: true, message: "Essa sugestão já virou tarefa ou não se aplica mais." };

  const now = new Date();
  const rows = chosen.map((s) => ({ ...taskFromSuggestion(s, now), assigned_to: user.id }));
  const { error: insErr, count } = await supabase.from("tasks").insert(rows, { count: "exact" });
  if (insErr) return { message: insErr.code === "23505" ? "Já existe uma tarefa pendente para essa sugestão." : "Não foi possível criar a tarefa." };

  revalidatePath("/acompanhamento");
  revalidatePath("/tarefas");
  revalidatePath("/");
  return { ok: true, message: `${count ?? rows.length} tarefa(s) criada(s) em Tarefas.` };
}
