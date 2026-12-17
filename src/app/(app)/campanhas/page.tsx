import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Plus, Radar } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/user";
import { listCampaigns, placesUsageThisMonth } from "@/lib/hunter/queries";
import { monthlyRequestLimit, placesConfigured } from "@/lib/hunter/client";
import { CAMPAIGN_STATUS_LABEL } from "@/lib/hunter/validation";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { FormAlert } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { UsageBar } from "@/components/hunter/usage-bar";

export const metadata: Metadata = { title: "Campanhas" };
const dt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export default function CampanhasPage() {
  return (
    <>
      <PageHeader title="Campanhas" description="Prospecção no Google Maps: defina o que buscar e onde; as empresas entram no CRM sem duplicar."
        actions={<Link href="/campanhas/nova" className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700"><Plus className="size-4" aria-hidden /> Nova campanha</Link>} />
      <Suspense fallback={<Skeleton className="h-72 w-full rounded-xl" />}><Content /></Suspense>
    </>
  );
}

async function Content() {
  await getCurrentUser();
  const [rows, used] = await Promise.all([listCampaigns(), placesUsageThisMonth()]);
  const limit = monthlyRequestLimit();
  return (
    <div className="space-y-4">
      {!placesConfigured() && <FormAlert>Chave da Google Places API não configurada. Adicione GOOGLE_PLACES_API_KEY ao .env.local e reinicie o servidor.</FormAlert>}
      <UsageBar used={used} limit={limit} />
      {rows.length === 0 ? (
        <EmptyState icon={Radar} title="Nenhuma campanha ainda" description="Crie a primeira campanha para encontrar empresas no Google Maps." />
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-white shadow-sm"><div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b border-line bg-surface text-left text-xs font-medium uppercase tracking-wide text-muted">
              <tr><th className="px-4 py-3">Campanha</th><th className="px-4 py-3">Busca</th><th className="px-4 py-3">Empresas</th><th className="px-4 py-3">Última execução</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((c) => (
                <tr key={c.id} className="hover:bg-brand-50/40">
                  <td className="px-4 py-3"><Link href={`/campanhas/${c.id}`} className="font-medium text-ink hover:text-brand-600">{c.name}</Link>
                    <div className="mt-1"><Badge tone={c.status === "completed" ? "success" : "neutral"}>{CAMPAIGN_STATUS_LABEL[c.status] ?? c.status}</Badge></div></td>
                  <td className="px-4 py-3 text-muted">{c.segment} · {c.location}</td>
                  <td className="px-4 py-3 text-ink">{c.campaign_leads?.[0]?.count ?? 0}</td>
                  <td className="px-4 py-3 text-muted">{c.last_run_at ? dt.format(new Date(c.last_run_at)) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div></div>
      )}
    </div>
  );
}
