import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Archive, ArchiveRestore, ExternalLink, Pencil } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/user";
import { getCompany, getCompanyTimeline, listCompanyContacts } from "@/lib/crm/queries";
import { CompanyConversationCard } from "@/components/bot/company-conversation";
import { setCompanyArchivedAction, setContactArchivedAction } from "@/lib/crm/actions";
import { describeActivity } from "@/lib/crm/timeline";
import { COMPANY_STATUS_LABEL, COMPANY_STATUS_TONE, uuidSchema } from "@/lib/crm/validation";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { FormAlert } from "@/components/ui/form";
import { Skeleton } from "@/components/ui/skeleton";
import { ContactForm } from "@/components/crm/contact-form";
import { DealForm, ProposalForm, TaskForm } from "@/components/pipeline/forms";
import { TaskList } from "@/components/pipeline/task-list";
import { AnalysisCard } from "@/components/auditor/analysis-card";
import { OutreachSection } from "@/components/sdr/outreach-section";
import { scoreBand } from "@/lib/auditor/audit";
import { listCompanyDeals, listCompanyProposals, listCompanyTasks, listServiceOptions, listTeam } from "@/lib/crm/pipeline-queries";
import { PROPOSAL_STATUS, PROPOSAL_TONE, STAGE_LABEL, formatDate, formatMoney, type ProposalStatus, type Stage } from "@/lib/crm/pipeline";

export const metadata: Metadata = { title: "Empresa" };

const dt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export default function EmpresaPage({ params }: PageProps<"/empresas/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <CompanyDetail params={params} />
    </Suspense>
  );
}

async function CompanyDetail({ params }: { params: PageProps<"/empresas/[id]">["params"] }) {
  await getCurrentUser();
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const company = await getCompany(id);
  if (!company) notFound();
  const [contacts, timeline, deals, tasks, proposals, services, team] = await Promise.all([
    listCompanyContacts(id), getCompanyTimeline(id), listCompanyDeals(id), listCompanyTasks(id), listCompanyProposals(id), listServiceOptions(), listTeam(),
  ]);
  const contactOpts = contacts.map((c) => ({ id: c.id, name: c.name }));
  const dealOpts = deals.map((d) => ({ id: d.id, name: `${STAGE_LABEL[d.stage as Stage]} · ${formatMoney(d.proposal_value ?? d.estimated_value)}${d.service ? ` · ${d.service.name}` : ""}` }));
  const openTasks = tasks.filter((t) => t.status === "pending").length;
  const status = company.status as keyof typeof COMPANY_STATUS_LABEL;
  const link = (href: string | null, label: string | null) =>
    href ? <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand-600 hover:text-brand-700">{label ?? href}<ExternalLink className="size-3" aria-hidden /></a> : "—";

  const info: [string, React.ReactNode][] = [
    ["Segmento", company.segment ?? "—"],
    ["Site", link(company.website, company.website_domain)],
    ["Instagram", link(company.instagram_url, "Abrir perfil")],
    ["Telefone", company.phone ?? "—"],
    ["E-mail", company.email ? <a href={`mailto:${company.email}`} className="text-brand-600">{company.email}</a> : "—"],
    ["Endereço", [company.address, company.city && `${company.city}${company.state ? `/${company.state}` : ""}`].filter(Boolean).join(" · ") || "—"],
    ["Origem", company.source === "manual" ? "Cadastro manual" : company.source === "google_places" ? "Google Maps (Hunter)" : company.source],
    ["Google Maps", link(company.google_maps_url, "Ver no Google Maps")],
    ["Cadastrada em", dt.format(new Date(company.created_at))],
  ];

  return (
    <>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <Link href="/empresas" className="text-sm text-muted hover:text-ink">← Empresas</Link>
          <h1 className="mt-1 truncate text-2xl font-bold tracking-tight text-ink">{company.name}</h1>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge tone={COMPANY_STATUS_TONE[status] ?? "neutral"}>{COMPANY_STATUS_LABEL[status] ?? company.status}</Badge>
            {company.lead_score != null && <Badge tone={scoreBand(company.lead_score).tone}>Nota {company.lead_score} · {scoreBand(company.lead_score).label}</Badge>}
            {company.do_not_contact && <Badge tone="danger">Não contatar</Badge>}
            {company.archived_at && <Badge>Arquivada</Badge>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/pipeline/nova?empresa=${id}`} className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700">
            + Nova oportunidade
          </Link>
          <Link href={`/arquivos?empresa=${id}`} className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-white px-4 text-sm font-medium text-ink hover:bg-brand-50">
            Arquivos
          </Link>
          <Link href={`/empresas/${id}/editar`} className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-white px-4 text-sm font-medium text-ink hover:bg-brand-50">
            <Pencil className="size-4" aria-hidden /> Editar
          </Link>
          <form action={setCompanyArchivedAction}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="archive" value={company.archived_at ? "0" : "1"} />
            <button type="submit" className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-white px-4 text-sm font-medium text-ink hover:bg-brand-50">
              {company.archived_at ? <><ArchiveRestore className="size-4" aria-hidden /> Restaurar</> : <><Archive className="size-4" aria-hidden /> Arquivar</>}
            </button>
          </form>
        </div>
      </div>

      {company.archived_at && <div className="mb-4"><FormAlert tone="info">Empresa arquivada em {dt.format(new Date(company.archived_at))}. O histórico foi preservado.</FormAlert></div>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 [&>*]:min-w-0">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Dados da empresa" />
            <CardBody>
              <dl className="grid gap-4 sm:grid-cols-2">
                {info.map(([k, val]) => (
                  <div key={k} className="min-w-0"><dt className="text-xs font-medium uppercase tracking-wide text-muted">{k}</dt><dd className="mt-1 break-words text-sm text-ink">{val}</dd></div>
                ))}
              </dl>
              {company.notes && <div className="mt-5 border-t border-line pt-4"><p className="text-xs font-medium uppercase tracking-wide text-muted">Observações</p><p className="mt-1 whitespace-pre-wrap text-sm text-ink">{company.notes}</p></div>}
            </CardBody>
          </Card>

          <Suspense fallback={<Skeleton className="h-40 w-full rounded-xl" />}>
            <AnalysisCard companyId={id} archived={Boolean(company.archived_at)} />
          </Suspense>

          <Suspense fallback={<Skeleton className="h-32 w-full rounded-xl" />}>
            <OutreachSection company={company} />
          </Suspense>

          <Suspense fallback={<Skeleton className="h-32 w-full rounded-xl" />}>
            <CompanyConversationCard companyId={id} />
          </Suspense>

          <Card>
            <CardHeader title={`Contatos (${contacts.length})`} />
            <CardBody className="space-y-5">
              {contacts.length > 0 && (
                <ul className="divide-y divide-line rounded-lg border border-line">
                  {contacts.map((c) => (
                    <li key={c.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-ink">{c.name}{c.position && <span className="font-normal text-muted"> · {c.position}</span>}</p>
                        <p className="truncate text-xs text-muted">{[c.email, c.phone].filter(Boolean).join(" · ") || "Sem e-mail ou telefone"}</p>
                      </div>
                      <div className="flex gap-3 text-sm">
                        <Link href={`/contatos/${c.id}/editar`} className="text-brand-600 hover:text-brand-700">Editar</Link>
                        <form action={setContactArchivedAction}>
                          <input type="hidden" name="id" value={c.id} /><input type="hidden" name="archive" value="1" />
                          <button type="submit" className="text-muted hover:text-red-600">Arquivar</button>
                        </form>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <div>
                <p className="mb-3 text-sm font-semibold text-ink">Novo contato</p>
                <ContactForm mode="create" initial={{ company_id: id }} />
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={`Oportunidades (${deals.length})`} />
            <CardBody className="space-y-4">
              {deals.length > 0 && (
                <ul className="divide-y divide-line rounded-lg border border-line">
                  {deals.map((d) => (
                    <li key={d.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                      <div className="min-w-0 flex-1">
                        <Link href={`/pipeline/${d.id}`} className="font-medium text-ink hover:text-brand-600">{STAGE_LABEL[d.stage as Stage]}</Link>
                        <p className="truncate text-xs text-muted">{[d.service?.name, d.responsible?.full_name || d.responsible?.email, d.expected_close_date && `previsão ${formatDate(d.expected_close_date)}`].filter(Boolean).join(" · ") || "—"}</p>
                      </div>
                      <span className="font-medium text-ink">{formatMoney(d.proposal_value ?? d.estimated_value)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <details className="group rounded-lg border border-dashed border-line p-3" open={deals.length === 0}>
                <summary className="cursor-pointer text-sm font-semibold text-brand-600">+ Nova oportunidade</summary>
                <div className="mt-3"><DealForm initial={{ company_id: id }} services={services} contacts={contactOpts} team={team} /></div>
              </details>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={`Tarefas (${openTasks} pendentes)`} />
            <CardBody className="space-y-4">
              {tasks.length > 0 && <TaskList tasks={tasks} showCompany={false} />}
              <details className="rounded-lg border border-dashed border-line p-3">
                <summary className="cursor-pointer text-sm font-semibold text-brand-600">+ Nova tarefa</summary>
                <div className="mt-3"><TaskForm initial={{ company_id: id }} team={team} deals={dealOpts} /></div>
              </details>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={`Propostas (${proposals.length})`} />
            <CardBody className="space-y-4">
              {proposals.length > 0 && (
                <ul className="divide-y divide-line rounded-lg border border-line">
                  {proposals.map((p) => (
                    <li key={p.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                      <div className="min-w-0 flex-1">
                        <Link href={`/propostas/${p.id}`} className="font-medium text-ink hover:text-brand-600">{formatMoney(p.value)}</Link>
                        <p className="truncate text-xs text-muted">{[p.service?.name, p.valid_until && `válida até ${formatDate(p.valid_until)}`].filter(Boolean).join(" · ") || "—"}</p>
                      </div>
                      <Badge tone={PROPOSAL_TONE[p.status as ProposalStatus] ?? "neutral"}>{PROPOSAL_STATUS[p.status as ProposalStatus] ?? p.status}</Badge>
                    </li>
                  ))}
                </ul>
              )}
              <details className="rounded-lg border border-dashed border-line p-3">
                <summary className="cursor-pointer text-sm font-semibold text-brand-600">+ Nova proposta</summary>
                <div className="mt-3"><ProposalForm initial={{ company_id: id }} services={services} deals={dealOpts} /></div>
              </details>
            </CardBody>
          </Card>
        </div>

        <Card className="h-fit">
          <CardHeader title="Histórico" description="Tudo o que aconteceu com esta empresa." />
          <CardBody>
            {timeline.length === 0 ? <p className="text-sm text-muted">Sem registros.</p> : (
              <ol className="relative space-y-4 border-l border-line pl-4">
                {timeline.map((t) => {
                  const d = describeActivity(t);
                  return (
                    <li key={t.id} className="relative">
                      <span className="absolute -left-[21px] top-1.5 size-2.5 rounded-full border-2 border-white bg-brand-500" aria-hidden />
                      <p className="text-sm font-medium text-ink">{d.title}</p>
                      {d.detail && <p className="break-words text-xs text-muted">{d.detail}</p>}
                      <p className="text-xs text-slate-400">{dt.format(new Date(t.created_at))} · {t.actorName}</p>
                    </li>
                  );
                })}
              </ol>
            )}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
