import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { FileText } from "lucide-react";
import { getCurrentUser, isAdmin } from "@/lib/auth/user";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/crm/validation";
import { CATEGORIES, formatSize, type Category } from "@/lib/documents/rules";
import { FileActions, UploadForm } from "@/components/documents/upload-form";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Arquivos" };
const dt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export default function ArquivosPage({ searchParams }: PageProps<"/arquivos">) {
  return (
    <>
      <PageHeader title="Arquivos" description="Contratos, propostas, notas e documentos da equipe. Armazenamento privado: só quem tem acesso ao CRM baixa." />
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}><Content searchParams={searchParams} /></Suspense>
    </>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/arquivos">["searchParams"] }) {
  await connection();
  const [user, sp] = await Promise.all([getCurrentUser(), searchParams]);
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const cat = typeof sp.tipo === "string" && sp.tipo in CATEGORIES ? (sp.tipo as Category) : "";
  const empresa = typeof sp.empresa === "string" && uuidSchema.safeParse(sp.empresa).success ? sp.empresa : "";
  const supabase = await createClient();

  let query = supabase.from("documents").select("id, name, size_bytes, category, notes, created_at, uploaded_by, company:companies(id, name)")
    .order("created_at", { ascending: false }).limit(200);
  if (q) query = query.ilike("name", `%${q.replace(/[%_\\]/g, "")}%`);
  if (cat) query = query.eq("category", cat);
  if (empresa) query = query.eq("company_id", empresa);
  const [{ data: docs }, { data: companies }] = await Promise.all([
    query,
    supabase.from("companies").select("id, name").is("archived_at", null).order("name").limit(500),
  ]);
  const filtered = Boolean(q || cat || empresa);

  return (
    <div className="max-w-5xl space-y-6">
      <Card>
        <CardHeader title="Enviar arquivos" description="PDF, Word, Excel, PowerPoint, imagens, texto, CSV ou ZIP — até 20 MB cada." />
        <CardBody><UploadForm companies={companies ?? []} defaultCompanyId={empresa || undefined} /></CardBody>
      </Card>

      <Card>
        <CardHeader title="Arquivos" description={`${docs?.length ?? 0} ${filtered ? "encontrado(s)" : "no total (últimos 200)"}`} />
        <CardBody className="space-y-4">
          <form className="flex flex-wrap gap-2">
            <input name="q" defaultValue={q} placeholder="Buscar pelo nome" className="h-10 min-w-48 flex-1 rounded-lg border border-line bg-white px-3 text-sm text-ink" />
            <select name="tipo" defaultValue={cat} className="h-10 rounded-lg border border-line bg-white px-3 text-sm text-ink">
              <option value="">Todos os tipos</option>
              {Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select name="empresa" defaultValue={empresa} className="h-10 max-w-60 rounded-lg border border-line bg-white px-3 text-sm text-ink">
              <option value="">Todas as empresas</option>
              {(companies ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <button className="h-10 rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700">Filtrar</button>
            {filtered && <Link href="/arquivos" className="inline-flex h-10 items-center px-2 text-sm text-muted hover:text-ink">Limpar</Link>}
          </form>
          {!docs?.length ? <p className="text-sm text-muted">{filtered ? "Nenhum arquivo com esses filtros." : "Nenhum arquivo ainda."}</p> : (
            <ul className="divide-y divide-line">
              {docs.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <FileText className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">{d.name}</p>
                      <p className="text-xs text-muted">
                        {[formatSize(d.size_bytes), dt.format(new Date(d.created_at)), d.company?.name, d.notes].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <Badge tone="neutral">{CATEGORIES[d.category as Category] ?? d.category}</Badge>
                  </div>
                  <FileActions id={d.id} canDelete={d.uploaded_by === user.id || isAdmin(user)} />
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
