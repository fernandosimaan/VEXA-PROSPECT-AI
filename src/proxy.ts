import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { publicEnv } from "@/lib/env";

// Rotas acessíveis sem login.
const PUBLIC_PATHS = ["/login", "/esqueci-senha", "/auth", "/api/health", "/privacidade"];

function isPublic(pathname: string): boolean {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * Renova a sessão do Supabase (cookies) e protege as rotas do app.
 * Não substitui a verificação em cada página/ação (ver src/lib/auth/user.ts).
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    publicEnv.supabaseUrl,
    publicEnv.supabasePublishableKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  // Não colocar código entre a criação do cliente e getClaims (renovação de sessão).
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  const { pathname, search } = request.nextUrl;

  const redirectTo = (path: string) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    url.search = "";
    if (path === "/login" && pathname !== "/") url.searchParams.set("next", pathname + search);
    const res = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => res.cookies.set(c));
    return res;
  };

  if (!signedIn && !isPublic(pathname)) return redirectTo("/login");
  if (signedIn && (pathname === "/login" || pathname === "/esqueci-senha")) return redirectTo("/");

  return response;
}

export const config = {
  matcher: [
    // Tudo exceto arquivos estáticos, imagens otimizadas, ícones, /brand e a API interna
    // (/api/internal se autentica sozinha pelo segredo do n8n; não usa sessão).
    "/((?!_next/static|_next/image|icon.png|apple-icon.png|favicon.ico|brand/|robots.txt|api/internal/).*)",
  ],
};
