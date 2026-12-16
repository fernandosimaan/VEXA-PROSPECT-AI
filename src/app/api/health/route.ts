import { NextResponse } from "next/server";
import { checkSupabaseHealth } from "@/lib/supabase/health";

/** Health check para o proxy/Docker no VPS. Não expõe chaves nem detalhes internos. */
export async function GET() {
  const supabase = await checkSupabaseHealth();
  return NextResponse.json(
    { status: supabase.ok ? "ok" : "degraded", supabase: supabase.ok ? "ok" : "unreachable" },
    { status: supabase.ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
