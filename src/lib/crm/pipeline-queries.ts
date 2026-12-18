import "server-only";
import { createClient } from "@/lib/supabase/server";

const DEAL_CARD = "id, stage, estimated_value, proposal_value, probability, expected_close_date, updated_at, company:companies!inner(id, name, city, do_not_contact), service:services(name), responsible:profiles(full_name, email)";

/** Oportunidades não arquivadas para o Kanban (RLS aplica). */
export async function listBoardDeals() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("deals").select(DEAL_CARD).is("archived_at", null).order("updated_at", { ascending: false }).limit(500);
  if (error) throw new Error(`Falha ao carregar o pipeline: ${error.message}`);
  return data ?? [];
}

export async function getDeal(id: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("deals").select("*, company:companies(id, name)").eq("id", id).maybeSingle();
  return data;
}

export async function listCompanyDeals(companyId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("deals").select(DEAL_CARD).eq("company_id", companyId).is("archived_at", null).order("created_at", { ascending: false });
  return data ?? [];
}

const TASK_ROW = "id, title, description, due_date, priority, status, completed_at, company_id, deal_id, assigned_to, company:companies(id, name), assignee:profiles!tasks_assigned_to_fkey(full_name, email)";

export type TaskFilter = { status: "pending" | "done" | "cancelled" | "all"; mine: boolean; overdue: boolean; userId: string };

export async function listTasks(f: TaskFilter) {
  const supabase = await createClient();
  let q = supabase.from("tasks").select(TASK_ROW);
  if (f.status !== "all") q = q.eq("status", f.status);
  if (f.mine) q = q.eq("assigned_to", f.userId);
  if (f.overdue) q = q.eq("status", "pending").lt("due_date", new Date().toISOString());
  const { data, error } = await q.order("due_date", { ascending: true, nullsFirst: false }).limit(300);
  if (error) throw new Error(`Falha ao listar tarefas: ${error.message}`);
  return data ?? [];
}

export async function listCompanyTasks(companyId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("tasks").select(TASK_ROW).eq("company_id", companyId).order("status").order("due_date", { ascending: true, nullsFirst: false }).limit(100);
  return data ?? [];
}

export async function getTask(id: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("tasks").select(TASK_ROW).eq("id", id).maybeSingle();
  return data;
}

const PROPOSAL_ROW = "id, value, status, sent_at, valid_until, notes, created_at, company_id, deal_id, service_id, company:companies(id, name), service:services(name)";

export async function listProposals(status?: string) {
  const supabase = await createClient();
  let q = supabase.from("proposals").select(PROPOSAL_ROW);
  if (status) q = q.eq("status", status);
  const { data, error } = await q.order("created_at", { ascending: false }).limit(300);
  if (error) throw new Error(`Falha ao listar propostas: ${error.message}`);
  return data ?? [];
}

export async function listCompanyProposals(companyId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("proposals").select(PROPOSAL_ROW).eq("company_id", companyId).order("created_at", { ascending: false });
  return data ?? [];
}

export async function getProposal(id: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("proposals").select(PROPOSAL_ROW).eq("id", id).maybeSingle();
  return data;
}

/** Equipe (para responsável/atribuição) e catálogo ativo. */
export async function listTeam() {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id, full_name, email").eq("active", true).order("full_name");
  return (data ?? []).map((p) => ({ id: p.id, name: p.full_name || p.email || "Usuário" }));
}

export async function listServiceOptions() {
  const supabase = await createClient();
  const { data } = await supabase.from("services").select("id, name").eq("active", true).order("name");
  return data ?? [];
}

export async function listCompanyContactOptions(companyId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("contacts").select("id, name").eq("company_id", companyId).is("archived_at", null).order("name");
  return data ?? [];
}

/** Empresas ativas para seleção (não arquivadas). */
export async function listCompanyOptions() {
  const supabase = await createClient();
  const { data } = await supabase.from("companies").select("id, name, city").is("archived_at", null).order("name").limit(1000);
  return (data ?? []).map((c) => ({ id: c.id, name: c.city ? `${c.name} — ${c.city}` : c.name }));
}
