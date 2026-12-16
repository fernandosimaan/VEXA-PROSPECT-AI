import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Usuário sem perfil ativo: encerra a sessão e volta ao login com aviso. */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  const url = new URL("/login", request.url);
  url.searchParams.set("erro", "inativo");
  return NextResponse.redirect(url, { headers: { "Cache-Control": "no-store" } });
}
