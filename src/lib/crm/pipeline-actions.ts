"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getActionUser } from "@/lib/auth/user";
import { fieldErrors, safeNextPath, type FormState } from "@/lib/auth/validation";
import { uuidSchema } from "@/lib/crm/validation";
import { STAGE_IDS, dealSchema, proposalSchema, taskSchema, type Stage } from "@/lib/crm/pipeline";

const SESSION = "Sua sessão expirou. Entre novamente.";
const FAIL = "Não foi possível salvar. Tente novamente.";

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};
const values = (fd: FormData) =>
  Object.fromEntries([...fd.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
const pick = (fd: FormData, keys: string[]) => Object.fromEntries(keys.map((k) => [k, str(fd, k)]));

function refresh(companyId?: string | null) {
  revalidatePath("/pipeline");
  revalidatePath("/tarefas");
  revalidatePath("/propostas");
  revalidatePath("/");
  if (companyId) revalidatePath(`/empresas/${companyId}`);
}

/** Mensagem amigável para erros conhecidos do banco (triggers de coerência). */
function dbMessage(message: string | undefined) {
  if (message?.includes("pertence a outra empresa")) return "O contato ou a oportunidade escolhida pertence a outra empresa.";
  return FAIL;
}

// ---------- Oportunidades ----------

const DEAL_KEYS = ["company_id", "contact_id", "service_id", "responsible_user", "stage", "estimated_value", "probability", "expected_close_date", "lost_reason"];

export async function saveDealAction(_p: FormState, fd: FormData): Promise<FormState> {
  const user = await getActionUser();
  if (!user) return { message: SESSION };
  const parsed = dealSchema.safeParse(pick(fd, DEAL_KEYS));
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: values(fd) };

  const supabase = await createClient();
  const id = str(fd, "id");
  if (id) {
    if (!uuidSchema.safeParse(id).success) return { message: "Oportunidade inválida." };
    const changes: Partial<typeof parsed.data> = { ...parsed.data };
    delete changes.company_id; // empresa não muda na edição
    const { data, error } = await supabase.from("deals").update(changes).eq("id", id).select("company_id");
    if (error || !data?.length) return { message: dbMessage(error?.message), values: values(fd) };
    refresh(data[0].company_id);
    redirect(safeNextPath(str(fd, "next"), `/empresas/${data[0].company_id}`));
  }

  const { error } = await supabase
    .from("deals")
    .insert({ ...parsed.data, responsible_user: parsed.data.responsible_user ?? user.id });
  if (error) return { message: dbMessage(error.message), values: values(fd) };
  refresh(parsed.data.company_id);
  return { ok: true, message: "Oportunidade criada." };
}

/** Mover card no Kanban. "Perdido" exige motivo: abre a edição em vez de mover direto. */
export async function moveDealAction(id: string, stage: string): Promise<{ ok: boolean; message?: string; needsReason?: boolean }> {
  const user = await getActionUser();
  if (!user) return { ok: false, message: SESSION };
  if (!uuidSchema.safeParse(id).success || !STAGE_IDS.includes(stage as Stage)) return { ok: false, message: "Movimento inválido." };
  if (stage === "lost") return { ok: false, needsReason: true };

  const supabase = await createClient();
  const { data, error } = await supabase.from("deals").update({ stage: stage as Stage }).eq("id", id).select("company_id");
  if (error || !data?.length) return { ok: false, message: FAIL };
  refresh(data[0].company_id);
  return { ok: true };
}

export async function archiveDealAction(fd: FormData): Promise<void> {
  const user = await getActionUser();
  if (!user) redirect("/login");
  const id = uuidSchema.safeParse(str(fd, "id"));
  if (!id.success) return;
  const supabase = await createClient();
  const { data } = await supabase.from("deals").update({ archived_at: new Date().toISOString() }).eq("id", id.data).select("company_id");
  refresh(data?.[0]?.company_id);
  redirect(data?.[0] ? `/empresas/${data[0].company_id}` : "/pipeline");
}

// ---------- Tarefas ----------

const TASK_KEYS = ["title", "description", "due_date", "priority", "assigned_to", "company_id", "deal_id"];

export async function saveTaskAction(_p: FormState, fd: FormData): Promise<FormState> {
  const user = await getActionUser();
  if (!user) return { message: SESSION };
  const parsed = taskSchema.safeParse(pick(fd, TASK_KEYS));
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: values(fd) };

  const data = { ...parsed.data, due_date: parsed.data.due_date === "invalid" ? null : parsed.data.due_date };
  const supabase = await createClient();
  const id = str(fd, "id");
  if (id) {
    if (!uuidSchema.safeParse(id).success) return { message: "Tarefa inválida." };
    const { data: rows, error } = await supabase.from("tasks").update(data).eq("id", id).select("company_id");
    if (error || !rows?.length) return { message: dbMessage(error?.message), values: values(fd) };
    refresh(rows[0].company_id);
    redirect(safeNextPath(str(fd, "next"), "/tarefas"));
  }

  const { error } = await supabase.from("tasks").insert({ ...data, assigned_to: data.assigned_to ?? user.id });
  if (error) return { message: dbMessage(error.message), values: values(fd) };
  refresh(data.company_id);
  return { ok: true, message: "Tarefa criada." };
}

export async function setTaskStatusAction(fd: FormData): Promise<void> {
  const user = await getActionUser();
  if (!user) redirect("/login");
  const id = uuidSchema.safeParse(str(fd, "id"));
  const status = str(fd, "status");
  if (!id.success || !["pending", "done", "cancelled"].includes(status)) return;
  const supabase = await createClient();
  const { data } = await supabase
    .from("tasks")
    .update({ status: status as "pending" | "done" | "cancelled" })
    .eq("id", id.data)
    .select("company_id");
  refresh(data?.[0]?.company_id);
}

// ---------- Propostas ----------

/** Proposta enviada: registra o valor na oportunidade e a move para "Proposta enviada" se ainda estiver antes dessa etapa. */
async function syncDealWithSentProposal(dealId: string, value: number) {
  const supabase = await createClient();
  const before = STAGE_IDS.slice(0, STAGE_IDS.indexOf("proposal_sent"));
  await supabase.from("deals").update({ proposal_value: value }).eq("id", dealId);
  await supabase.from("deals").update({ stage: "proposal_sent" }).eq("id", dealId).in("stage", before);
}

const PROPOSAL_KEYS = ["company_id", "deal_id", "service_id", "value", "status", "valid_until", "notes"];

export async function saveProposalAction(_p: FormState, fd: FormData): Promise<FormState> {
  const user = await getActionUser();
  if (!user) return { message: SESSION };
  const parsed = proposalSchema.safeParse(pick(fd, PROPOSAL_KEYS));
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: values(fd) };

  const supabase = await createClient();
  const id = str(fd, "id");
  const body = { ...parsed.data, value: parsed.data.value as number };

  if (id) {
    if (!uuidSchema.safeParse(id).success) return { message: "Proposta inválida." };
    const { data: current } = await supabase.from("proposals").select("status, sent_at").eq("id", id).maybeSingle();
    const sent_at = body.status === "sent" && !current?.sent_at ? new Date().toISOString() : current?.sent_at ?? null;
    const changes: Partial<typeof body> = { ...body };
    delete changes.company_id;
    const { data: rows, error } = await supabase.from("proposals").update({ ...changes, sent_at }).eq("id", id).select("company_id");
    if (error || !rows?.length) return { message: dbMessage(error?.message), values: values(fd) };
    if (body.deal_id && body.status === "sent" && current?.status !== "sent") await syncDealWithSentProposal(body.deal_id, body.value);
    refresh(rows[0].company_id);
    redirect(safeNextPath(str(fd, "next"), "/propostas"));
  }

  const { error } = await supabase
    .from("proposals")
    .insert({ ...body, sent_at: body.status === "sent" ? new Date().toISOString() : null });
  if (error) return { message: dbMessage(error.message), values: values(fd) };

  // Proposta enviada com oportunidade vinculada: atualiza valor e etapa da oportunidade.
  if (body.deal_id && body.status === "sent") await syncDealWithSentProposal(body.deal_id, body.value);
  refresh(body.company_id);
  return { ok: true, message: "Proposta registrada." };
}
