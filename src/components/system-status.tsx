import { connection } from "next/server";
import { CheckCircle2, CircleDashed, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { publicEnv } from "@/lib/env";
import { checkSupabaseHealth } from "@/lib/supabase/health";

type Row = { name: string; detail: string; state: "ok" | "error" | "pending"; note?: string };

/** Status real das integrações. Só verifica presença de variáveis; nunca exibe valores. */
export async function SystemStatus() {
  await connection(); // avaliar em tempo de requisição, não no build
  const supabase = await checkSupabaseHealth();
  const configured = (v: string | undefined) => Boolean(v && v.trim());

  const rows: Row[] = [
    {
      name: "Supabase",
      detail: new URL(publicEnv.supabaseUrl).host,
      state: supabase.ok ? "ok" : "error",
      note: supabase.ok ? `${supabase.latencyMs} ms` : "sem conexão",
    },
    {
      name: "n8n",
      detail: "Orquestração de automações",
      state: configured(process.env.N8N_BASE_URL) ? "ok" : "pending",
      note: "Etapa 6",
    },
    {
      name: "Google Places",
      detail: "Descoberta de empresas",
      state: configured(process.env.GOOGLE_PLACES_API_KEY) ? "ok" : "pending",
      note: "Hunter",
    },
    {
      name: "Anthropic (Claude)",
      detail: "Camada de IA",
      state: configured(process.env.ANTHROPIC_API_KEY) ? "ok" : "pending",
      note: "Camada de IA",
    },
  ];

  return (
    <ul className="divide-y divide-line">
      {rows.map((r) => (
        <li key={r.name} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
          {r.state === "ok" && <CheckCircle2 className="size-5 text-emerald-600" aria-label="ok" />}
          {r.state === "error" && <XCircle className="size-5 text-red-600" aria-label="erro" />}
          {r.state === "pending" && <CircleDashed className="size-5 text-slate-400" aria-label="pendente" />}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-ink">{r.name}</p>
            <p className="truncate text-xs text-muted">
              {r.detail}
              {r.note && <span className="text-slate-400"> · {r.note}</span>}
            </p>
          </div>
          <Badge className="shrink-0" tone={r.state === "ok" ? "success" : r.state === "error" ? "danger" : "neutral"}>
            {r.state === "ok" ? "Conectado" : r.state === "error" ? "Falha" : "Não configurado"}
          </Badge>
        </li>
      ))}
    </ul>
  );
}
