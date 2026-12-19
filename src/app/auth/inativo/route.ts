import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { publicUrl } from "@/lib/http/public-url";

/** Usuário sem perfil ativo: encerra a sessão e volta ao login com aviso. */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  const url = publicUrl("/login", request);
  url.searchParams.set("erro", "inativo");
  return NextResponse.redirect(url, { headers: { "Cache-Control": "no-store" } });
}
