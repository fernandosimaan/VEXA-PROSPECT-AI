"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getActionUser } from "@/lib/auth/user";
import { fieldErrors, type FormState } from "@/lib/auth/validation";
import { findDuplicates } from "@/lib/crm/queries";
import {
  companySchema,
  contactSchema,
  normalizeDomain,
  normalizePhone,
  uuidSchema,
} from "@/lib/crm/validation";

const SESSION_MSG = "Sua sessão expirou. Entre novamente.";
const GENERIC_MSG = "Não foi possível salvar. Tente novamente.";

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};

const formValues = (fd: FormData) =>
  Object.fromEntries([...fd.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;

function readCompany(fd: FormData) {
  return companySchema.safeParse({
    name: str(fd, "name"),
    website: str(fd, "website"),
    phone: str(fd, "phone"),
    email: str(fd, "email"),
    instagram_url: str(fd, "instagram_url"),
    address: str(fd, "address"),
    city: str(fd, "city"),
    state: str(fd, "state"),
    segment: str(fd, "segment"),
    status: str(fd, "status") || "new",
    do_not_contact: fd.get("do_not_contact") === "on",
    notes: str(fd, "notes"),
  });
}

async function duplicateWarning(fd: FormData, data: { website: string | null; phone: string | null }, excludeId?: string) {
  if (fd.get("confirm_duplicate") === "on") return null;
  const dups = await findDuplicates({ domain: normalizeDomain(data.website), phone: normalizePhone(data.phone), excludeId });
  if (!dups.length) return null;
  const list = dups.map((d) => `${d.name}${d.city ? ` (${d.city})` : ""}${d.archived_at ? " — arquivada" : ""}`).join("; ");
  return `Possível duplicata: já existe empresa com o mesmo site ou telefone — ${list}. Confira antes de salvar ou marque "Salvar mesmo assim".`;
}

// ---------- Empresas ----------

export async function createCompanyAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getActionUser();
  if (!user) return { message: SESSION_MSG };

  const parsed = readCompany(fd);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(fd) };

  const dup = await duplicateWarning(fd, parsed.data);
  if (dup) return { message: dup, values: { ...formValues(fd), _dup: "1" } };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("companies")
    .insert({ ...parsed.data, source: "manual" })
    .select("id")
    .single();
  if (error || !data) return { message: GENERIC_MSG, values: formValues(fd) };

  revalidatePath("/empresas");
  redirect(`/empresas/${data.id}`);
}

export async function updateCompanyAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getActionUser();
  if (!user) return { message: SESSION_MSG };

  const id = uuidSchema.safeParse(str(fd, "id"));
  if (!id.success) return { message: "Empresa inválida." };

  const parsed = readCompany(fd);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(fd) };

  const dup = await duplicateWarning(fd, parsed.data, id.data);
  if (dup) return { message: dup, values: { ...formValues(fd), _dup: "1" } };

  const supabase = await createClient();
  const { data, error } = await supabase.from("companies").update(parsed.data).eq("id", id.data).select("id");
  if (error || !data?.length) return { message: GENERIC_MSG, values: formValues(fd) };

  revalidatePath("/empresas");
  revalidatePath(`/empresas/${id.data}`);
  redirect(`/empresas/${id.data}`);
}

/** Arquivar/restaurar (nunca exclui: preserva histórico). */
export async function setCompanyArchivedAction(fd: FormData): Promise<void> {
  const user = await getActionUser();
  if (!user) redirect("/login");
  const id = uuidSchema.safeParse(str(fd, "id"));
  if (!id.success) return;
  const archive = str(fd, "archive") === "1";

  const supabase = await createClient();
  await supabase
    .from("companies")
    .update({ archived_at: archive ? new Date().toISOString() : null })
    .eq("id", id.data);

  revalidatePath("/empresas");
  revalidatePath(`/empresas/${id.data}`);
}

// ---------- Contatos ----------

export async function createContactAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getActionUser();
  if (!user) return { message: SESSION_MSG };

  const companyId = uuidSchema.safeParse(str(fd, "company_id"));
  if (!companyId.success) return { message: "Empresa inválida." };

  const parsed = contactSchema.safeParse({
    name: str(fd, "name"),
    position: str(fd, "position"),
    email: str(fd, "email"),
    phone: str(fd, "phone"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(fd) };

  const supabase = await createClient();
  const { error } = await supabase.from("contacts").insert({ ...parsed.data, company_id: companyId.data });
  if (error) return { message: GENERIC_MSG, values: formValues(fd) };

  revalidatePath(`/empresas/${companyId.data}`);
  revalidatePath("/contatos");
  return { ok: true, message: "Contato adicionado." };
}

export async function updateContactAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getActionUser();
  if (!user) return { message: SESSION_MSG };

  const id = uuidSchema.safeParse(str(fd, "id"));
  if (!id.success) return { message: "Contato inválido." };

  const parsed = contactSchema.safeParse({
    name: str(fd, "name"),
    position: str(fd, "position"),
    email: str(fd, "email"),
    phone: str(fd, "phone"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(fd) };

  const supabase = await createClient();
  const { data, error } = await supabase.from("contacts").update(parsed.data).eq("id", id.data).select("company_id");
  if (error || !data?.length) return { message: GENERIC_MSG, values: formValues(fd) };

  revalidatePath(`/empresas/${data[0].company_id}`);
  revalidatePath("/contatos");
  redirect(`/empresas/${data[0].company_id}`);
}

export async function setContactArchivedAction(fd: FormData): Promise<void> {
  const user = await getActionUser();
  if (!user) redirect("/login");
  const id = uuidSchema.safeParse(str(fd, "id"));
  if (!id.success) return;
  const archive = str(fd, "archive") === "1";

  const supabase = await createClient();
  const { data } = await supabase
    .from("contacts")
    .update({ archived_at: archive ? new Date().toISOString() : null })
    .eq("id", id.data)
    .select("company_id");

  if (data?.[0]) revalidatePath(`/empresas/${data[0].company_id}`);
  revalidatePath("/contatos");
}
