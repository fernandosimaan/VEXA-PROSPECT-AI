import type { Metadata } from "next";
import { Suspense } from "react";
import { safeNextPath } from "@/lib/auth/validation";
import { Skeleton } from "@/components/ui/skeleton";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

const NOTICES: Record<string, string> = {
  inativo: "Seu acesso está desativado. Fale com um administrador.",
  sessao: "Sua sessão expirou. Entre novamente.",
};

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <>
      <h1 className="text-xl font-bold text-ink">Entrar</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Use seu e-mail e senha da Vexa Flows.</p>
      <Suspense fallback={<FormSkeleton />}>
        <LoginFormWithParams searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function LoginFormWithParams({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const sp = await searchParams;
  const next = safeNextPath(Array.isArray(sp.next) ? sp.next[0] : sp.next);
  const erro = Array.isArray(sp.erro) ? sp.erro[0] : sp.erro;
  return <LoginForm next={next} notice={erro ? NOTICES[erro] : undefined} />;
}

function FormSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-10 w-full" />
    </div>
  );
}
