import "server-only";
import { publicEnv } from "@/lib/env";

export type SupabaseHealth =
  | { ok: true; latencyMs: number }
  | { ok: false; latencyMs: number; error: string };

/** Verifica conectividade real com o Supabase (endpoint público de saúde do Auth). */
export async function checkSupabaseHealth(timeoutMs = 5000): Promise<SupabaseHealth> {
  const started = performance.now();
  try {
    const res = await fetch(`${publicEnv.supabaseUrl}/auth/v1/health`, {
      headers: { apikey: publicEnv.supabasePublishableKey },
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    const latencyMs = Math.round(performance.now() - started);
    if (!res.ok) return { ok: false, latencyMs, error: `HTTP ${res.status}` };
    return { ok: true, latencyMs };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Math.round(performance.now() - started),
      error: err instanceof Error ? err.message : "erro desconhecido",
    };
  }
}
