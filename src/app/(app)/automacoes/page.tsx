import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { CheckCircle2, CircleDashed } from "lucide-react";
import { getCurrentUser, isAdmin } from "@/lib/auth/user";
import { secretConfigured } from "@/lib/automation/protocol";
import { listAutomationRequests } from "@/lib/automation/queries";
import { adminKeyStatus } from "@/lib/supabase/admin";
import { AccessDenied } from "@/components/access-denied";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { TestN8nButton } from "@/components/automation/test-button";

export const metadata: Metadata = { title: "Automações" };

const OP_LABEL: Record<string, string> = {
  "integration.test": "Teste de integração", "campaign.start": "Hunter (campanha)", "audit.request": "Auditor + nota",
  "outreach.generate": "SDR (rascunhos)", "company.sync": "Sincronizar empresa", "score.request": "Nota", "execution.status": "Consulta",
};
const STATUS: Record<string, { label: string; tone: "neutral" | "brand" | "success" | "danger" }> = {
  pending: { label: "Pendente", tone: "neutral" }, running: { label: "Executando", tone: "brand" },
  done: { label: "Concluída", tone: "success" }, error: { label: "Erro", tone: "danger" },
};
const dt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "medium", timeZone: "America/Sao_Paulo" });

export default function AutomacoesPage() {
  return (
    <>
      <PageHeader title="Automações" description="Integração com o n8n: agendamentos chamam o CRM com segurança e tudo fica registrado aqui." />
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}><Content /></Suspense>
    </>
  );
}

function summary(op: string, result: unknown): string {
  const r = (result ?? {}) as Record<string, unknown>;
  if (op === "audit.request" || op === "outreach.generate") {
    if (typeof r.processed === "number") return `${r.succeeded}/${r.processed} concluídas${r.stopped ? " · parou: limite/configuração" : ""}`;
    return typeof r.message === "string" ? r.message : "";
  }
  if (op === "campaign.start") {
    const s = r.summary as Record<string, number> | null;
    return s ? `${s.created} novas · ${s.existing} já existiam · ${s.requests} req.` : String(r.message ?? "");
  }
  if (op === "integration.test") return r.n8n ? "n8n respondeu" : "";
  return "";
}

async function Content() {
  await connection();
  const user = await getCurrentUser();
  if (!isAdmin(user)) return <AccessDenied />;
  const rows = await listAutomationRequests();
  const adminKey = adminKeyStatus();
  const checks = [
    { label: "Segredo compartilhado (N8N_WEBHOOK_SECRET)", ok: secretConfigured(process.env.N8N_WEBHOOK_SECRET) },
    { label: adminKey === "public_key" ? "Chave de serviço do Supabase (SUPABASE_SERVICE_ROLE_KEY): foi colada a chave pública (sb_publishable_). Use a chave secret (sb_secret_)." : "Chave de serviço do Supabase (SUPABASE_SERVICE_ROLE_KEY)", ok: adminKey === "ok" },
    { label: "URL do webhook de teste do n8n (N8N_WEBHOOK_URL)", ok: Boolean(process.env.N8N_WEBHOOK_URL?.trim()) },
  ];
  const ready = checks.every((c) => c.ok);

  return (
    <div className="max-w-4xl space-y-6">
      <Card>
        <CardHeader title="Configuração" description="Valores ficam só no servidor (deploy/.env); aqui só aparece se existem." />
        <CardBody className="space-y-4">
          <ul className="space-y-2">
            {checks.map((c) => (
              <li key={c.label} className="flex items-center gap-2 text-sm text-ink">
                {c.ok ? <CheckCircle2 className="size-4 text-emerald-600" aria-label="ok" /> : <CircleDashed className="size-4 text-slate-400" aria-label="pendente" />} {c.label}
              </li>
            ))}
          </ul>
          <TestN8nButton disabled={!ready} />
          <p className="text-xs text-muted">Endereço que o n8n chama: <code>https://crm.vexaflows.com/api/internal/v1</code> (header <code>x-vexa-key</code>).</p>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Últimas execuções" description="Cada pedido do n8n é registrado uma única vez (repetições são ignoradas)." />
        <CardBody>
          {rows.length === 0 ? <p className="text-sm text-muted">Nenhuma execução ainda.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-muted"><tr><th className="py-2 pr-3 font-medium">Quando</th><th className="pr-3 font-medium">Operação</th><th className="pr-3 font-medium">Status</th><th className="pr-3 font-medium">Duração</th><th className="font-medium">Resultado</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {rows.map((r) => {
                    const st = STATUS[r.status] ?? STATUS.pending;
                    const dur = r.finished_at ? Math.max(0, Math.round((+new Date(r.finished_at) - +new Date(r.started_at ?? r.requested_at)) / 1000)) : null;
                    return (
                      <tr key={r.id}>
                        <td className="whitespace-nowrap py-2 pr-3 text-muted">{dt.format(new Date(r.requested_at))}</td>
                        <td className="pr-3">{OP_LABEL[r.operation] ?? r.operation}<span className="block text-xs text-muted">{r.requested_by ? "pelo CRM" : "pelo n8n"}</span></td>
                        <td className="pr-3"><Badge tone={st.tone}>{st.label}</Badge></td>
                        <td className="whitespace-nowrap pr-3 text-muted">{dur !== null ? `${dur}s` : "—"}</td>
                        <td className="text-muted">{r.error_message ?? summary(r.operation, r.result)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
