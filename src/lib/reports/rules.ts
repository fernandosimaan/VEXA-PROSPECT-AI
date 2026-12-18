// Follow-up e relatórios — regras puras (testadas em tests/unit/reports.test.ts).

export type Suggestion = {
  key: string; kind: string; priority: string; title: string; detail: string;
  company_id: string; company_name: string; deal_id: string | null; days: number | null;
};

export const SUGGESTION_KIND: Record<string, string> = {
  no_reply: "Sem resposta", stalled: "Oportunidade parada", draft_waiting: "Rascunho parado",
  proposal: "Proposta", hot_lead: "Lead quente",
};

const KEY_RE = /^(no_reply|stalled|draft|proposal|hot):[0-9a-f-]{36}(:[a-z_]+)?$/;
export const isSuggestionKey = (k: string) => KEY_RE.test(k);

/** Dias a partir de hoje para o vencimento da tarefa, pela prioridade. */
const DUE_DAYS: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 };

/** AAAA-MM-DD em Brasília somando `days`. */
export function dateInBrasilia(now: Date, days: number): string {
  const d = new Date(now.getTime() + days * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d);
}

/** Tarefa criada a partir de uma sugestão (título curto e direto, vencimento pela prioridade). */
export function taskFromSuggestion(s: Suggestion, now = new Date()) {
  const priority = ["low", "medium", "high", "urgent"].includes(s.priority) ? s.priority : "medium";
  const verb: Record<string, string> = {
    no_reply: "Fazer follow-up com", stalled: "Destravar oportunidade de", draft_waiting: "Revisar abordagem de",
    proposal: "Cobrar retorno da proposta de", hot_lead: "Gerar e enviar abordagem para",
  };
  return {
    title: `${verb[s.kind] ?? s.title} ${s.company_name}`.slice(0, 200),
    description: `${s.title}. ${s.detail}`.slice(0, 1000),
    priority: priority as "low" | "medium" | "high" | "urgent",
    due_date: new Date(`${dateInBrasilia(now, DUE_DAYS[priority])}T23:59:00-03:00`).toISOString(),
    company_id: s.company_id,
    deal_id: s.deal_id,
    suggestion_key: s.key,
  };
}

// ---------- Relatórios ----------
export const PERIODS = { "30d": { label: "Últimos 30 dias", days: 30 }, "90d": { label: "Últimos 90 dias", days: 90 }, "12m": { label: "Últimos 12 meses", days: 365 }, all: { label: "Tudo", days: null } } as const;
export type PeriodKey = keyof typeof PERIODS;

export function parsePeriod(v: unknown, now = new Date()): { key: PeriodKey; from: Date } {
  const key = (typeof v === "string" && v in PERIODS ? v : "90d") as PeriodKey;
  const days = PERIODS[key].days;
  return { key, from: days === null ? new Date("2000-01-01T00:00:00Z") : new Date(now.getTime() - days * 86_400_000) };
}

/** Percentual com 1 casa; nulo quando a base é zero. */
export function pct(part: number, base: number): number | null {
  if (!base) return null;
  return Math.round((part / base) * 1000) / 10;
}

export type Funnel = { found: number; analyzed: number; hot: number; approached: number; replied: number; meeting: number; proposal: number; won: number };
export const FUNNEL_STEPS: { key: keyof Funnel; label: string }[] = [
  { key: "found", label: "Empresas encontradas" }, { key: "analyzed", label: "Analisadas pela IA" },
  { key: "hot", label: "Leads quentes (nota ≥ 70)" }, { key: "approached", label: "Abordadas" },
  { key: "replied", label: "Responderam" }, { key: "meeting", label: "Reunião" },
  { key: "proposal", label: "Proposta" }, { key: "won", label: "Fechadas" },
];

/** Linhas do funil com conversão em relação à etapa anterior e ao topo. */
export function funnelRows(f: Funnel) {
  return FUNNEL_STEPS.map((s, i) => ({
    ...s,
    value: f[s.key] ?? 0,
    fromPrev: i === 0 ? null : pct(f[s.key] ?? 0, f[FUNNEL_STEPS[i - 1].key] ?? 0),
    fromTop: pct(f[s.key] ?? 0, f.found ?? 0),
  }));
}
