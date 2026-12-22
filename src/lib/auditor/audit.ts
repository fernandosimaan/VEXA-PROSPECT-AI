import { siteQuality, siteQualityLine } from "@/lib/auditor/site-quality";
import { z } from "zod";
import { isInstagram, isMobileBR, type SiteSignals } from "@/lib/auditor/parse";

// Auditor + Lead Scoring — regras puras (testadas em tests/unit/auditor.test.ts).

export type CompanyInput = {
  name: string; segment: string | null; city: string | null; state: string | null; address: string | null;
  website: string | null; phone: string | null; phone_normalized: string | null; email: string | null;
  instagram_url: string | null; google_maps_url: string | null; notes: string | null; do_not_contact: boolean;
};

export type ServiceInput = { id: string; name: string; description: string | null; problems_solved: string | null; target_audience: string | null };

export type SiteSummary =
  | { status: "ok"; finalUrl: string; https: boolean; pages: { id: string; url: string; text: string }[]; signals: SiteSignals; loadMs?: number }
  | { status: "no_site" | "not_own_site" | "error"; reason: string };

// ---------- Saída da IA ----------
// Campos decisivos primeiro (a IA gera na ordem do schema: se a resposta for cortada, perde só o fim, não a nota).
// Textos longos demais são cortados em vez de invalidar a análise inteira (a chamada já foi paga).
const txt = (max: number) => z.string().min(1).transform((s) => s.slice(0, max));
const upTo = <T extends z.ZodType>(item: T, n: number) => z.array(item).transform((a) => a.slice(0, n));
export const auditOutputSchema = z.object({
  fit_score: z.number().int().min(0).max(100),
  fit_justification: txt(500),
  recommended_service: z.string().transform((s) => s.slice(0, 10)),
  confidence: z.number().min(0).max(1),
  summary: txt(900),
  opportunities: upTo(z.object({ service: z.string().transform((s) => s.slice(0, 10)), reason: txt(400) }), 3).default([]),
  observed_facts: upTo(z.object({ fact: txt(300), source: txt(80) }), 8).default([]),
  hypotheses: upTo(z.object({ hypothesis: txt(300), based_on: txt(300) }), 4).default([]),
});
export type AuditOutput = z.infer<typeof auditOutputSchema>;

export const serviceCode = (i: number) => `S${i + 1}`;

/** Remove fontes inventadas e serviços fora do catálogo; mapeia códigos para IDs. */
export function sanitizeAudit(out: AuditOutput, allowedSources: string[], services: ServiceInput[]) {
  const codeToId = new Map(services.map((s, i) => [serviceCode(i), s.id]));
  const facts = out.observed_facts.filter((f) => allowedSources.includes(f.source));
  const opportunities = out.opportunities
    .filter((o) => codeToId.has(o.service))
    .map((o) => ({ service_id: codeToId.get(o.service)!, service_name: services.find((s) => s.id === codeToId.get(o.service))?.name ?? "", reason: o.reason }));
  const recommended = codeToId.get(out.recommended_service) ?? null;
  return {
    summary: out.summary,
    observed_facts: facts,
    hypotheses: out.hypotheses,
    opportunities,
    recommended_service_id: recommended && opportunities.some((o) => o.service_id === recommended) ? recommended : (opportunities[0]?.service_id ?? null),
    confidence: Math.round(out.confidence * 100) / 100,
    fit_score: out.fit_score,
    fit_justification: out.fit_justification,
    dropped: { facts: out.observed_facts.length - facts.length, opportunities: out.opportunities.length - opportunities.length },
  };
}

// ---------- Prompt ----------
export const AUDIT_SYSTEM = `Você é o Auditor comercial da Vexa Flows (automação, IA e sistemas para empresas). Analise UMA empresa usando SOMENTE os dados fornecidos.
Regras obrigatórias:
- Nunca invente dados. Fato observado = algo que está literalmente nos dados, com a fonte (use exatamente um dos IDs de fonte fornecidos).
- Hipótese = suposição razoável, sempre marcada como tal e com a base que a sustenta. Nunca afirme que a empresa tem um problema sem evidência.
- Recomende serviços SOMENTE do catálogo (códigos S1, S2...), no máximo 3, só com evidência de necessidade. Um principal; complementares só com justificativa. Não ofereça tudo.
- Não cite preços, prazos ou limites. Não prometa integrações.
- fit_score (0–100): o quanto a empresa provavelmente se beneficiaria dos serviços da Vexa, considerando sinais digitais e porte aparente. Dados escassos → nota moderada e confiança baixa.
- confidence (0–1): quanto os dados sustentam a análise. Sem site lido, confiança ≤ 0,5.
- Seja CONCISO (a resposta tem limite de tamanho): summary em até 3 frases; no máximo 6 fatos e 3 hipóteses, cada um com até 1 frase curta; justificativas com até 2 frases. Preencha primeiro fit_score, fit_justification e recommended_service.
- Escreva em português do Brasil, objetivo. Se não houver serviço adequado, use recommended_service = "none".`;

const clip = (s: string | null | undefined, n: number) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

export function buildAuditPrompt(c: CompanyInput, site: SiteSummary, services: ServiceInput[]) {
  const sources: string[] = ["crm"];
  const lines: string[] = [];
  lines.push("## Empresa (fonte: crm)");
  const fields: [string, string | null][] = [
    ["Nome", c.name], ["Segmento", c.segment], ["Cidade/UF", [c.city, c.state].filter(Boolean).join("/") || null],
    ["Endereço", c.address], ["Site cadastrado", c.website], ["Telefone", c.phone],
    ["Tipo de telefone", c.phone_normalized ? (isMobileBR(c.phone_normalized) ? "celular" : "fixo") : null],
    ["E-mail", c.email], ["Instagram", c.instagram_url ?? (isInstagram(c.website) ? c.website : null)],
    ["Google Maps", c.google_maps_url ? "possui ficha no Google Maps" : null], ["Observações internas", clip(c.notes, 400) || null],
  ];
  for (const [k, v] of fields) if (v) lines.push(`- ${k}: ${v}`);

  lines.push("", "## Site da empresa");
  if (site.status === "ok") {
    sources.push("site:sinais");
    const s = site.signals;
    lines.push(`(fonte: site:sinais) URL final: ${site.finalUrl} · HTTPS: ${site.https ? "sim" : "não"} · título: ${s.title ?? "—"} · descrição: ${clip(s.description, 200) || "—"}`);
    lines.push(`Sinais detectados no código: link WhatsApp=${s.whatsappLink ? "sim" : "não"}, formulário=${s.form ? "sim" : "não"}, chat/atendimento online=${s.chatWidget ? "sim" : "não"}, agendamento online/menção a agendar=${s.booking ? "sim" : "não"}, pixel/analytics=${s.analytics ? "sim" : "não"}, Instagram linkado=${s.instagramLink ? "sim" : "não"}, e-mails=${s.emails.join(", ") || "nenhum"}`);
    lines.push(`(fonte: site:sinais) ${siteQualityLine(siteQuality(site))} Se estiver deixando a desejar, inclua o serviço de Site (reformulação) entre as oportunidades.`);
    for (const p of site.pages) {
      sources.push(p.id);
      lines.push("", `### Texto da página (fonte: ${p.id}) — ${p.url}`, clip(p.text, p.id === "site:inicio" ? 3000 : 1500));
    }
  } else {
    lines.push(`Não lido: ${site.reason}`);
  }

  lines.push("", "## Catálogo de serviços da Vexa Flows");
  services.forEach((s, i) => {
    lines.push(`${serviceCode(i)} — ${s.name}: ${clip(s.description, 220)}${s.problems_solved ? ` | Resolve: ${clip(s.problems_solved, 220)}` : ""}${s.target_audience ? ` | Para: ${clip(s.target_audience, 160)}` : ""}`);
  });
  lines.push("", `IDs de fonte válidos: ${sources.join(", ")}`);
  return { prompt: lines.join("\n"), sources };
}

// ---------- Lead Scoring determinístico ----------
export type Criterion = { key: string; label: string; points: number; max: number };
const MISSING_NAME: Record<string, string> = { phone: "celular", site: "site próprio no ar", https: "HTTPS", instagram: "Instagram", email: "e-mail", channel: "WhatsApp/formulário no site", address: "endereço", segment: "segmento" };

/** Nota de "contatabilidade e presença digital" (0–100), sem IA. */
export function deterministicScore(c: CompanyInput, site: SiteSummary): { score: number; criteria: Criterion[] } {
  const ok = site.status === "ok";
  const sig = ok ? site.signals : null;
  const mobile = isMobileBR(c.phone_normalized);
  const crit: Criterion[] = [
    { key: "phone", label: mobile ? "Celular (WhatsApp possível)" : c.phone_normalized ? "Só telefone fixo" : "Sem telefone", points: mobile ? 30 : c.phone_normalized ? 10 : 0, max: 30 },
    { key: "site", label: ok ? "Site próprio no ar" : site.status === "error" ? "Site fora do ar" : "Sem site próprio", points: ok ? 20 : site.status === "error" ? 5 : 0, max: 20 },
    { key: "https", label: "Site com HTTPS", points: ok && site.https ? 5 : 0, max: 5 },
    { key: "instagram", label: "Instagram", points: c.instagram_url || isInstagram(c.website) || sig?.instagramLink ? 15 : 0, max: 15 },
    { key: "email", label: "E-mail", points: c.email || (sig && sig.emails.length > 0) ? 10 : 0, max: 10 },
    { key: "channel", label: "WhatsApp ou formulário no site", points: sig && (sig.whatsappLink || sig.form) ? 10 : 0, max: 10 },
    { key: "address", label: "Endereço", points: c.address ? 5 : 0, max: 5 },
    { key: "segment", label: "Segmento definido", points: c.segment ? 5 : 0, max: 5 },
  ];
  return { score: Math.min(100, crit.reduce((s, x) => s + x.points, 0)), criteria: crit };
}

/** Nota final: 40% determinística + 60% IA; "não contatar" zera. */
export function finalScore(det: number, ai: number, doNotContact: boolean): number {
  return doNotContact ? 0 : Math.round(det * 0.4 + ai * 0.6);
}

export function scoreBand(score: number | null | undefined): { label: string; tone: "success" | "warning" | "neutral" | "danger" } {
  if (score == null) return { label: "Sem nota", tone: "neutral" };
  if (score >= 70) return { label: "Quente", tone: "success" };
  if (score >= 45) return { label: "Morno", tone: "warning" };
  return { label: "Frio", tone: "danger" };
}

export function buildJustification(det: { score: number; criteria: Criterion[] }, ai: { fit_score: number; fit_justification: string }, doNotContact: boolean): string {
  if (doNotContact) return "Empresa marcada como “não contatar”: nota zerada.";
  const missing = det.criteria.filter((c) => c.points < c.max).map((c) => MISSING_NAME[c.key] ?? c.key);
  return `Presença/contato ${det.score}/100${missing.length ? ` (faltam: ${missing.join(", ")})` : ""}. Aderência aos serviços (IA) ${ai.fit_score}/100: ${ai.fit_justification}`;
}
