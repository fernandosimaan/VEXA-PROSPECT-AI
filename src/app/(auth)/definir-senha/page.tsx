import type { Metadata } from "next";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth/user";
import { Skeleton } from "@/components/ui/skeleton";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Definir senha" };

export default function DefinirSenhaPage() {
  return (
    <>
      <h1 className="text-xl font-bold text-ink">Definir senha</h1>
      <Suspense fallback={<Skeleton className="mt-6 h-48 w-full" />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const user = await getCurrentUser(); // exige sessão (vinda do link de convite/recuperação)
  return (
    <>
      <p className="mb-6 mt-1 text-sm text-muted">
        Conta: <span className="font-medium text-ink">{user.email}</span>
      </p>
      <PasswordForm />
    </>
  );
}
