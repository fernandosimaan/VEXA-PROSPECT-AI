import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Role = "admin" | "sales";

export type CurrentUser = {
  id: string;
  email: string;
  fullName: string;
  role: Role;
};

/**
 * Camada de acesso ao usuário (DAL). Valida o JWT (getClaims) e carrega o perfil.
 * - Sem sessão → /login
 * - Perfil inativo ou ausente → encerra sessão (/auth/inativo)
 * Deduplicado por requisição com React cache().
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  if (error || !sub) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, email, full_name, role, active")
    .eq("id", sub)
    .maybeSingle();

  if (!profile || !profile.active) redirect("/auth/inativo");

  return {
    id: profile.id,
    email: profile.email ?? String(data.claims.email ?? ""),
    fullName: profile.full_name?.trim() || profile.email || "Usuário",
    role: profile.role === "admin" ? "admin" : "sales",
  };
});

/**
 * Para Server Actions: valida sessão E perfil ativo; retorna null em vez de redirecionar.
 * Toda ação que altera dados deve chamar esta função (o proxy não basta).
 */
export async function getActionUser(): Promise<{ id: string; role: Role } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  if (error || !sub) return null;
  const { data: profile } = await supabase.from("profiles").select("role, active").eq("id", sub).maybeSingle();
  if (!profile?.active) return null;
  return { id: sub, role: profile.role === "admin" ? "admin" : "sales" };
}

export function isAdmin(user: CurrentUser): boolean {
  return user.role === "admin";
}
