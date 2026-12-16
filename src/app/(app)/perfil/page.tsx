import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { KeyRound } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/user";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "Meu perfil" };

export default function PerfilPage() {
  return (
    <>
      <PageHeader title="Meu perfil" description="Seus dados de acesso ao sistema." />
      <Suspense fallback={<Skeleton className="h-64 w-full max-w-2xl" />}>
        <ProfileContent />
      </Suspense>
    </>
  );
}

async function ProfileContent() {
  const user = await getCurrentUser();
  return (
    <div className="grid max-w-2xl gap-6">
      <Card>
        <CardHeader title="Dados pessoais" />
        <CardBody className="space-y-5">
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-muted">E-mail</dt>
              <dd className="mt-1 truncate text-sm text-ink">{user.email}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-muted">Papel</dt>
              <dd className="mt-1">
                <Badge tone={user.role === "admin" ? "brand" : "neutral"}>
                  {user.role === "admin" ? "Administrador" : "Comercial"}
                </Badge>
              </dd>
            </div>
          </dl>
          <ProfileForm fullName={user.fullName === user.email ? "" : user.fullName} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Segurança" />
        <CardBody>
          <Link
            href="/definir-senha"
            className="inline-flex items-center gap-2 text-sm font-medium text-brand-600 hover:text-brand-700"
          >
            <KeyRound className="size-4" aria-hidden /> Alterar senha
          </Link>
          <p className="mt-1 text-xs text-muted">Papel e e-mail só podem ser alterados por um administrador.</p>
        </CardBody>
      </Card>
    </div>
  );
}
