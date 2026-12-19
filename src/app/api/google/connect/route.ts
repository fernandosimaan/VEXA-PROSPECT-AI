import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { publicUrl } from "@/lib/http/public-url";
import { getActionUser } from "@/lib/auth/user";
import { authUrl, googleConfigured } from "@/lib/agenda/google";

// Inicia a conexão do Google Agenda (somente admin). Estado anti-CSRF em cookie httpOnly.
export async function GET(req: NextRequest) {
  const user = await getActionUser();
  const back = publicUrl("/agenda", req);
  if (!user || user.role !== "admin") { back.searchParams.set("google", "sem_permissao"); return NextResponse.redirect(back); }
  if (!googleConfigured()) { back.searchParams.set("google", "nao_configurado"); return NextResponse.redirect(back); }
  const state = randomBytes(24).toString("base64url");
  const res = NextResponse.redirect(authUrl(state));
  res.cookies.set("vpa_google_state", state, { httpOnly: true, secure: back.protocol === "https:", sameSite: "lax", path: "/api/google", maxAge: 600 });
  return res;
}
