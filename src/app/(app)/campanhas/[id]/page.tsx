import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ExternalLink } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/user";
import { getCampaign, listCampaignCompanies, placesUsageThisMonth } from "@/lib/hunter/queries";
import { monthlyRequestLimit, placesConfigured } from "@/lib/hunter/client";
import { CAMPAIGN_STATUS_LABEL } from "@/lib/hunter/validation";
import { uuidSchema } from "@/lib/crm/validation";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { RunCampaignButton } from "@/components/hunter/run-button";
import { UsageBar } from "@/components/hunter/usage-bar";

export const metadata: Metadata = { title: "Campanha" };
const dt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export default function CampanhaPage({ params }: PageProps<"/campanhas/[id]">) {
  return <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}><Detail params={params} /></Suspense>;
}

async function Detail({ params }: { params: PageProps<"/campanhas/[id]">["params"] }) {
  await getCurrentUser();
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const c = await getCampaign(id);
  if (!c) notFound();
  const [companies, used] = await Promise.all([listCampaignCompanies(id), placesUsageThisMonth()]);
  const services = (c.campaign_services ?? []).map((s) => s.service?.name).filter(Boolean);

  return (
    <>
      <Link href="/campanhas" className="text-sm text-muted hover:text-ink">← Campanhas</Link>
      <div className="mb-6 mt-1 flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-bold tracking-tight text-ink">{c.name}</h1>
        <Badge tone={c.status === "completed" ? "success" : "neutral"}>{CAMPAIGN_STATUS_LABEL[c.status] ?? c.status}</Badge>
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 [&>*]:min-w-0">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Busca" />
            <CardBody className="space-y-4">
              <dl className="grid gap-4 sm:grid-cols-3">
                <div><dt className="text-xs font-medium uppercase tracking-wide text-muted">O que</dt><dd className="mt-1 text-sm text-ink">{c.segment}</dd></div>
                <div><dt className="text-xs font-medium uppercase tracking-wide text-muted">Onde</dt><dd className="mt-1 text-sm text-ink">{c.location}</dd></div>
                <div><dt className="text-xs font-medium uppercase tracking-wide text-muted">Quantidade</dt><dd className="mt-1 text-sm text-ink">até {c.target_quantity ?? 20}</dd></div>
              </dl>
              {services.length > 0 && <p className="text-sm text-muted">Serviços: {services.join(", ")}</p>}
              {c.last_run_at && <p className="text-xs text-muted">Última execução: {dt.format(new Date(c.last_run_at))}</p>}
              <RunCampaignButton id={c.id} rerun={Boolean(c.last_run_at)} disabled={!placesConfigured() || c.status === "cancelled"} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={`Empresas encontradas (${companies.length})`} description={<>Dados de <span className="font-medium">Google Maps</span></>} />
            {companies.length === 0 ? <CardBody><p className="text-sm text-muted">Nenhuma empresa ainda. Execute a busca.</p></CardBody> : (
              <ul className="divide-y divide-line">
                {companies.map(({ company: co }) => (
                  <li key={co.id} className="flex flex-col gap-1 px-5 py-3 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <Link href={`/empresas/${co.id}`} className="text-sm font-medium text-ink hover:text-brand-600">{co.name}</Link>
                      <p className="truncate text-xs text-muted">{[co.city && `${co.city}${co.state ? `/${co.state}` : ""}`, co.phone, co.website_domain].filter(Boolean).join(" · ") || "—"}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {co.source !== "google_places" && <Badge>Já estava no CRM</Badge>}
                      {co.do_not_contact && <Badge tone="danger">Não contatar</Badge>}
                      {co.google_maps_url && <a href={co.google_maps_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-brand-600">Google Maps<ExternalLink className="size-3" aria-hidden /></a>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <div><UsageBar used={used} limit={monthlyRequestLimit()} /></div>
      </div>
    </>
  );
}
