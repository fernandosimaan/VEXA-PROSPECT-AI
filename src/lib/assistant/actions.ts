"use server";

import { z } from "zod";
import { getActionUser } from "@/lib/auth/user";
import { createClient } from "@/lib/supabase/server";
import { answerQuestion, assistantError, type AssistantAnswer } from "@/lib/assistant/service";
import { historySchema } from "@/lib/assistant/rules";

const inputSchema = z.object({ question: z.string().trim().min(2, "Escreva a pergunta.").max(1000, "Pergunta longa demais (até 1.000 caracteres)."), history: historySchema });

export type AskResult = ({ ok: true } & AssistantAnswer) | { ok: false; message: string };

/** Pergunta ao assistente do CRM. Só leitura: as consultas usam a sessão do usuário (RLS). */
export async function askAssistantAction(input: unknown): Promise<AskResult> {
  const user = await getActionUser();
  if (!user) return { ok: false, message: "Sua sessão expirou. Entre novamente." };
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Pergunta inválida." };
  try {
    const supabase = await createClient();
    return { ok: true, ...(await answerQuestion(supabase, parsed.data.question, parsed.data.history)) };
  } catch (e) {
    console.error("[assistente]", e instanceof Error ? e.message : e);
    return { ok: false, message: assistantError(e) };
  }
}
