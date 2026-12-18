import { z } from "zod";

// Regras puras de oportunidades, tarefas e propostas (testadas em tests/unit/pipeline.test.ts).

// ---------- Etapas do pipeline (ordem do manual, Etapa 2.3) ----------
export const STAGES = [
  { id: "new_lead", label: "Novo lead" },
  { id: "analyzing", label: "Em análise" },
  { id: "qualified", label: "Qualificado" },
  { id: "outreach_ready", label: "Abordagem preparada" },
  { id: "contacted", label: "Contato realizado" },
  { id: "replied", label: "Respondeu" },
  { id: "meeting_scheduled", label: "Reunião agendada" },
  { id: "meeting_done", label: "Reunião realizada" },
  { id: "proposal_sent", label: "Proposta enviada" },
  { id: "negotiation", label: "Negociação" },
  { id: "won", label: "Fechado" },
  { id: "lost", label: "Perdido" },
] as const;
export type Stage = (typeof STAGES)[number]["id"];
export const STAGE_IDS = STAGES.map((s) => s.id) as [Stage, ...Stage[]];
export const STAGE_LABEL = Object.fromEntries(STAGES.map((s) => [s.id, s.label])) as Record<Stage, string>;

export const PRIORITY = { low: "Baixa", medium: "Média", high: "Alta", urgent: "Urgente" } as const;
export type Priority = keyof typeof PRIORITY;
export const PRIORITY_TONE: Record<Priority, "neutral" | "brand" | "warning" | "danger"> = {
  low: "neutral", medium: "brand", high: "warning", urgent: "danger",
};

export const TASK_STATUS = { pending: "Pendente", done: "Concluída", cancelled: "Cancelada" } as const;
export type TaskStatus = keyof typeof TASK_STATUS;

export const PROPOSAL_STATUS = {
  draft: "Rascunho", sent: "Enviada", accepted: "Aceita", rejected: "Recusada", expired: "Expirada",
} as const;
export type ProposalStatus = keyof typeof PROPOSAL_STATUS;
export const PROPOSAL_TONE: Record<ProposalStatus, "neutral" | "brand" | "success" | "danger" | "warning"> = {
  draft: "neutral", sent: "brand", accepted: "success", rejected: "danger", expired: "warning",
};

// ---------- Conversões ----------

/** Aceita "1234", "1.234,56", "1234.56", "R$ 1.234". Retorna null se vazio; NaN se inválido. */
export function parseBRL(input: string): number | null {
  const s = input.replace(/R\$|\s/g, "").trim();
  if (!s) return null;
  const normalized = s.includes(",")
    ? s.replace(/\./g, "").replace(",", ".")
    : /^\d{1,3}(\.\d{3})+$/.test(s) // "1.500" / "3.000.000" = separador de milhar
      ? s.replace(/\./g, "")
      : s;
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return Number.NaN;
  return Number(normalized);
}

/** Data do formulário (AAAA-MM-DD) → fim do dia em Brasília, em ISO. */
export function dueDateToISO(date: string): string | null {
  if (!date) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "invalid";
  const d = new Date(`${date}T23:59:00-03:00`);
  return Number.isNaN(d.getTime()) ? "invalid" : d.toISOString();
}

/** ISO → AAAA-MM-DD no fuso de Brasília (para preencher <input type="date">). */
export function isoToDateInput(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(iso));
}

export function isOverdue(dueISO: string | null, status: string, now = new Date()): boolean {
  return status === "pending" && Boolean(dueISO) && new Date(dueISO!) < now;
}

// ---------- Schemas ----------

const optUuid = z.string().transform((v) => (v === "" ? null : v)).pipe(z.uuid({ message: "Seleção inválida." }).nullable());
const money = (label: string) =>
  z.string().transform((v, ctx) => {
    const n = parseBRL(v);
    if (n !== null && (Number.isNaN(n) || n < 0 || n > 999_999_999)) {
      ctx.addIssue({ code: "custom", message: `${label} inválido (ex.: 1.500,00).` });
      return z.NEVER;
    }
    return n;
  });
const optDate = z
  .string()
  .transform((v) => (v === "" ? null : v))
  .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), "Data inválida.");
const optText = (max: number) => z.string().trim().max(max, `Máximo de ${max} caracteres.`).transform((v) => (v === "" ? null : v));

export const dealSchema = z
  .object({
    company_id: z.uuid({ message: "Empresa inválida." }),
    contact_id: optUuid,
    service_id: optUuid,
    responsible_user: optUuid,
    stage: z.enum(STAGE_IDS, { message: "Etapa inválida." }),
    estimated_value: money("Valor estimado"),
    probability: z
      .string()
      .transform((v) => (v === "" ? null : Number(v)))
      .refine((v) => v === null || (Number.isInteger(v) && v >= 0 && v <= 100), "Use um número de 0 a 100."),
    expected_close_date: optDate,
    lost_reason: optText(500),
  })
  .refine((d) => d.stage !== "lost" || Boolean(d.lost_reason), { message: "Informe o motivo da perda.", path: ["lost_reason"] });
export type DealInput = z.infer<typeof dealSchema>;

export const taskSchema = z.object({
  title: z.string().trim().min(2, "Informe a tarefa.").max(200, "Máximo de 200 caracteres."),
  description: optText(2000),
  due_date: z
    .string()
    .transform((v) => dueDateToISO(v))
    .refine((v) => v !== "invalid", "Data inválida."),
  priority: z.enum(Object.keys(PRIORITY) as [Priority, ...Priority[]], { message: "Prioridade inválida." }),
  assigned_to: optUuid,
  company_id: optUuid,
  deal_id: optUuid,
});
export type TaskInput = z.infer<typeof taskSchema>;

export const proposalSchema = z.object({
  company_id: z.uuid({ message: "Empresa inválida." }),
  deal_id: optUuid,
  service_id: optUuid,
  value: money("Valor").refine((v) => v !== null, "Informe o valor da proposta."),
  status: z.enum(Object.keys(PROPOSAL_STATUS) as [ProposalStatus, ...ProposalStatus[]], { message: "Status inválido." }),
  valid_until: optDate,
  notes: optText(2000),
});
export type ProposalInput = z.infer<typeof proposalSchema>;

// ---------- Formatação ----------
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const formatMoney = (v: number | string | null | undefined) =>
  v === null || v === undefined || v === "" ? "—" : brl.format(Number(v));
/** Valor para preencher campo de texto (1234.5 → "1.234,50"). */
export const moneyInput = (v: number | string | null | undefined) =>
  v === null || v === undefined || v === "" ? "" : new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2 }).format(Number(v));
const dfmt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Sao_Paulo" });
export const formatDate = (iso: string | null | undefined) => (iso ? dfmt.format(new Date(iso.length === 10 ? `${iso}T12:00:00-03:00` : iso)) : "—");
