import { z } from "zod";

const money = (max: number) =>
  z.string().trim().transform((v) => Number.parseFloat(v.replace(",", "."))).pipe(
    z.number({ error: "Informe um valor." }).positive("Precisa ser maior que zero.").max(max, `Máximo US$ ${max}.`),
  );

/** Orçamento global de IA (USD). Limite diário é opcional (vazio = sem limite diário). */
export const aiBudgetSchema = z.object({
  month_limit: money(1000),
  day_limit: z.union([z.literal("").transform(() => null), money(1000)]),
}).refine((v) => v.day_limit === null || v.day_limit <= v.month_limit, { path: ["day_limit"], message: "O limite diário não pode passar do mensal." });

/** Resposta do teste de conexão. */
export const aiPingSchema = z.object({ ok: z.boolean(), message: z.string().max(300) });

export const AI_TASK_LABEL: Record<string, string> = {
  test: "Teste de conexão", audit: "Auditor", lead_score: "Lead Scoring", sdr_draft: "SDR (rascunho)", bot_reply: "Bot WhatsApp (Gemini)", assistant: "Assistente do CRM (Gemini)",
};
