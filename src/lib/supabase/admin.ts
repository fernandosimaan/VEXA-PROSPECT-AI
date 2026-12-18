import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";
import type { Database } from "@/types/database";

/** "ok" | "missing" | "public_key" (colaram a chave publishable/anon no lugar da secreta). */
export function adminKeyStatus(): "ok" | "missing" | "public_key" {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!key) return "missing";
  if (key.startsWith("sb_publishable_") || key === publicEnv.supabasePublishableKey) return "public_key";
  return "ok";
}

export function adminConfigured(): boolean {
  return adminKeyStatus() === "ok";
}

/**
 * Cliente com service role (ignora RLS). SOMENTE na API interna chamada pelo n8n, depois de validar o segredo.
 * Nunca usar em páginas ou Server Actions de usuário.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!key || adminKeyStatus() !== "ok") throw new Error("SUPABASE_SERVICE_ROLE_KEY ausente ou com a chave pública.");
  return createSupabaseClient<Database>(publicEnv.supabaseUrl, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
