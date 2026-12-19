import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { publicUrl } from "@/lib/http/public-url";
import { getActionUser } from "@/lib/auth/user";
import { connectWithCode, GoogleError } from "@/lib/agenda/google";

function sameState(a: string | undefined, b: string | null): boolean {
  if (!a || !b || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

export async function GET(req: NextRequest) {
  const back = publicUrl("/agenda", req);
  const done = (code: string, detail?: string) => {
    back.searchParams.set("google", code);
    if (detail) back.searchParams.set("detalhe", detail.slice(0, 200));
    const res = NextResponse.redirect(back);
    res.cookies.delete({ name: "vpa_google_state", path: "/api/google" });
    return res;
  };
  const user = await getActionUser();
  if (!user || user.role !== "admin") return done("sem_permissao");
  const q = req.nextUrl.searchParams;
  if (!sameState(req.cookies.get("vpa_google_state")?.value, q.get("state"))) return done("erro", "Sessão de conexão expirada. Tente de novo.");
  if (q.get("error")) return done("erro", q.get("error") === "access_denied" ? "Acesso não autorizado no Google." : q.get("error")!);
  const code = q.get("code");
  if (!code) return done("erro", "O Google não devolveu o código.");
  try {
    await connectWithCode(code, user.id);
    return done("ok");
  } catch (e) {
    return done("erro", e instanceof GoogleError ? e.message : "Falha ao conectar.");
  }
}
