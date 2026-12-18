import "server-only";
import { createClient } from "@/lib/supabase/server";
import { PAGE_SIZE, quoted, type ListParams } from "@/lib/crm/validation";
import type { Database } from "@/types/database";

export type Company = Database["public"]["Tables"]["companies"]["Row"];
export type Contact = Database["public"]["Tables"]["contacts"]["Row"];
export type Activity = Database["public"]["Tables"]["activity_log"]["Row"];

const range = (page: number) => [(page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1] as const;

/** Lista paginada de empresas (RLS aplica). */
export async function listCompanies(p: ListParams) {
  const supabase = await createClient();
  let query = supabase
    .from("companies")
    .select("id, name, city, state, segment, status, website_domain, phone, do_not_contact, archived_at, created_at, lead_score", {
      count: "exact",
    });

  query = p.archived ? query.not("archived_at", "is", null) : query.is("archived_at", null);
  if (p.status) query = query.eq("status", p.status);
  if (p.q) {
    const like = quoted(`%${p.q}%`);
    query = query.or(`name.ilike.${like},city.ilike.${like},segment.ilike.${like},website_domain.ilike.${like}`);
  }

  const [from, to] = range(p.page);
  query = p.sort === "score"
    ? query.order("lead_score", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false })
    : query.order("created_at", { ascending: false });
  const { data, count, error } = await query.range(from, to);
  if (error) throw new Error(`Falha ao listar empresas: ${error.message}`);
  return { rows: data ?? [], total: count ?? 0 };
}

export async function getCompany(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("companies").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`Falha ao carregar empresa: ${error.message}`);
  return data;
}

/** Possíveis duplicatas por domínio ou telefone normalizados (regra da Etapa 4.3). */
export async function findDuplicates(opts: { domain: string | null; phone: string | null; excludeId?: string }) {
  const filters = [
    opts.domain ? `website_domain.eq.${quoted(opts.domain)}` : null,
    opts.phone ? `phone_normalized.eq.${quoted(opts.phone)}` : null,
  ].filter(Boolean) as string[];
  if (!filters.length) return [];
  const supabase = await createClient();
  let query = supabase.from("companies").select("id, name, city, archived_at").or(filters.join(",")).limit(5);
  if (opts.excludeId) query = query.neq("id", opts.excludeId);
  const { data } = await query;
  return data ?? [];
}

export async function listCompanyContacts(companyId: string, includeArchived = false) {
  const supabase = await createClient();
  let query = supabase.from("contacts").select("*").eq("company_id", companyId);
  if (!includeArchived) query = query.is("archived_at", null);
  const { data, error } = await query.order("name");
  if (error) throw new Error(`Falha ao listar contatos: ${error.message}`);
  return data ?? [];
}

export async function getContact(id: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("contacts").select("*, company:companies(id, name)").eq("id", id).maybeSingle();
  return data;
}

/** Lista paginada de contatos com o nome da empresa. */
export async function listContacts(p: Pick<ListParams, "q" | "page" | "archived">) {
  const supabase = await createClient();
  let query = supabase
    .from("contacts")
    .select("id, name, position, email, phone, archived_at, company:companies!inner(id, name)", { count: "exact" });
  query = p.archived ? query.not("archived_at", "is", null) : query.is("archived_at", null);
  if (p.q) {
    const like = quoted(`%${p.q}%`);
    query = query.or(`name.ilike.${like},email.ilike.${like},position.ilike.${like}`);
  }
  const [from, to] = range(p.page);
  const { data, count, error } = await query.order("name").range(from, to);
  if (error) throw new Error(`Falha ao listar contatos: ${error.message}`);
  return { rows: data ?? [], total: count ?? 0 };
}

/** Linha do tempo da empresa com o nome de quem fez cada ação. */
export async function getCompanyTimeline(companyId: string, limit = 50) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("activity_log")
    .select("*")
    .eq("company_id", companyId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Falha ao carregar histórico: ${error.message}`);
  const rows = data ?? [];
  const actorIds = [...new Set(rows.map((r) => r.actor_id).filter(Boolean))] as string[];
  const names = new Map<string, string>();
  if (actorIds.length) {
    const { data: people } = await supabase.from("profiles").select("id, full_name, email").in("id", actorIds);
    people?.forEach((p) => names.set(p.id, p.full_name || p.email || "Usuário"));
  }
  return rows.map((r) => ({ ...r, actorName: r.actor_id ? (names.get(r.actor_id) ?? "Usuário") : "Sistema" }));
}
