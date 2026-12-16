import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { otpTypeSchema, safeNextPath } from "@/lib/auth/validation";
import { FormAlert } from "@/components/ui/form";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmForm } from "./confirm-form";

export const metadata: Metadata = { title: "Confirmar acesso" };

const TITLES: Record<string, string> = {
  invite: "Aceitar convite",
  recovery: "Criar nova senha",
};

/**
 * Destino dos links de e-mail (convite / recuperação).
 * O token só é consumido ao clicar em "Continuar" (POST), não ao abrir o link —
 * assim, pré-visualizações de e-mail e antivírus não invalidam o link.
 */
export default function ConfirmPage({ searchParams }: PageProps<"/auth/confirm">) {
  return (
    <Suspense fallback={<Skeleton className="h-32 w-full" />}>
      <ConfirmContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ConfirmContent({ searchParams }: { searchParams: PageProps<"/auth/confirm">["searchParams"] }) {
  const sp = await searchParams;
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const tokenHash = first(sp.token_hash);
  const type = otpTypeSchema.safeParse(first(sp.type));

  if (!tokenHash || !type.success) {
    return (
      <>
        <h1 className="mb-4 text-xl font-bold text-ink">Link inválido</h1>
        <FormAlert>Este link está incompleto ou expirou. Peça um novo convite ou uma nova recuperação de senha.</FormAlert>
        <div className="mt-5 text-center">
          <Link href="/login" className="text-sm font-medium text-brand-600 hover:text-brand-700">
            Ir para o login
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      <h1 className="text-xl font-bold text-ink">{TITLES[type.data] ?? "Confirmar acesso"}</h1>
      <p className="mb-6 mt-1 text-sm text-muted">
        Clique em continuar para validar o link
        {type.data === "invite" || type.data === "recovery" ? " e definir sua senha." : "."}
      </p>
      <ConfirmForm tokenHash={tokenHash} type={type.data} next={safeNextPath(first(sp.next))} />
    </>
  );
}
