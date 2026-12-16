import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth/user";
import { getContact } from "@/lib/crm/queries";
import { setContactArchivedAction } from "@/lib/crm/actions";
import { uuidSchema } from "@/lib/crm/validation";
import { Card, CardBody } from "@/components/ui/card";
import { FormAlert } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { ContactForm } from "@/components/crm/contact-form";

export const metadata: Metadata = { title: "Editar contato" };

export default function EditarContatoPage({ params }: PageProps<"/contatos/[id]/editar">) {
  return (
    <>
      <PageHeader title="Editar contato" />
      <Suspense fallback={<Skeleton className="h-64 w-full max-w-2xl rounded-xl" />}>
        <Content params={params} />
      </Suspense>
    </>
  );
}

async function Content({ params }: { params: PageProps<"/contatos/[id]/editar">["params"] }) {
  await getCurrentUser();
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const c = await getContact(id);
  if (!c) notFound();
  return (
    <div className="max-w-2xl space-y-4">
      <p className="text-sm text-muted">Empresa: <Link href={`/empresas/${c.company_id}`} className="font-medium text-brand-600">{c.company?.name}</Link></p>
      {c.archived_at && (
        <FormAlert tone="info">
          Contato arquivado.{" "}
          <form action={setContactArchivedAction} className="inline">
            <input type="hidden" name="id" value={c.id} /><input type="hidden" name="archive" value="0" />
            <button type="submit" className="font-medium underline">Restaurar</button>
          </form>
        </FormAlert>
      )}
      <Card><CardBody><ContactForm mode="edit" initial={c} /></CardBody></Card>
    </div>
  );
}
