import type { SiteSignals } from "@/lib/auditor/parse";

/**
 * Nota técnica do site (0–100), calculada em código a partir dos sinais lidos — sem IA (D-093).
 * Abaixo de SITE_WEAK_BELOW o site "está deixando a desejar": a abordagem elogia a empresa,
 * aponta 2–3 pontos e convida para a reunião com a demo do site novo.
 */
export const SITE_WEAK_BELOW = 60;

type SiteLike =
  | { status: "ok"; https: boolean; signals: SiteSignals; loadMs?: number }
  | { status: "no_site" | "not_own_site" | "error"; reason: string };

export type SiteCriterion = { label: string; points: number; max: number };
export type SiteQuality = { score: number; weak: boolean; criteria: SiteCriterion[]; issues: string[]; strengths: string[] };

export function siteQuality(site: SiteLike, now = new Date()): SiteQuality | null {
  if (site.status !== "ok") {
    if (site.status !== "error") return null;
    return { score: 0, weak: true, criteria: [], issues: ["o site não abriu na nossa verificação (o cliente pode estar perdendo visitas)"], strengths: [] };
  }
  const s = site.signals;
  const criteria: SiteCriterion[] = [];
  const issues: string[] = [];
  const strengths: string[] = [];
  const add = (label: string, points: number, max: number, issue: string | null, strength: string | null) => {
    criteria.push({ label, points, max });
    if (points < max && issue) issues.push(issue);
    if (points === max && strength) strengths.push(strength);
  };

  add("Adaptado ao celular", s.viewport === true ? 20 : 0, 20, "não está adaptado para celular (a maioria das visitas vem do celular)", "adaptado ao celular");
  const ms = site.loadMs;
  const speed = ms == null ? 8 : ms <= 2500 ? 15 : ms <= 4000 ? 8 : 0;
  add("Velocidade", speed, 15, ms != null && ms > 2500 ? `demora ${(ms / 1000).toFixed(1)} s para abrir` : null, "abre rápido");
  add("Botão de WhatsApp", s.whatsappLink ? 15 : 0, 15, "não tem botão de WhatsApp para o cliente chamar direto", "tem botão de WhatsApp");
  add("Segurança (HTTPS)", site.https ? 10 : 0, 10, "sem o cadeado de segurança (o navegador mostra \"não seguro\")", null);
  add("Descrição para o Google", s.description ? 10 : 0, 10, "sem descrição para aparecer bem no Google", null);
  add("Título da página", s.title ? 5 : 0, 5, "sem título de página no Google", null);
  add("Título principal (H1)", s.h1 ? 5 : 0, 5, "sem título principal na página inicial", null);
  add("Contato ou agendamento no site", s.form || s.booking || s.chatWidget ? 10 : 0, 10, "sem formulário, agendamento ou chat para o visitante virar cliente", "tem formulário/agendamento no site");
  add("Medição de visitas", s.analytics ? 5 : 0, 5, "sem medição de visitas (não dá para saber de onde vêm os clientes)", null);
  const imgs = s.images ?? 0;
  const noAlt = s.imagesNoAlt ?? 0;
  add("Imagens com descrição", imgs === 0 || noAlt / imgs <= 0.2 ? 5 : 0, 5, "imagens sem descrição (pior para o Google e acessibilidade)", null);

  let score = criteria.reduce((t, c) => t + c.points, 0);
  const year = s.copyrightYear ?? null;
  if (year && year <= now.getFullYear() - 2) {
    criteria.push({ label: `Rodapé desatualizado (© ${year})`, points: -10, max: 0 });
    issues.unshift(`o rodapé ainda mostra © ${year}, o que passa a impressão de site parado`);
    score -= 10;
  }
  score = Math.max(0, Math.min(100, score));
  return { score, weak: score < SITE_WEAK_BELOW, criteria, issues: issues.slice(0, 8), strengths };
}

/** Linha curta para prompts (IA): nota, veredito e pontos. */
export function siteQualityLine(q: { score: number; issues: string[] } | null): string | null {
  if (!q) return null;
  const weak = q.score < SITE_WEAK_BELOW;
  return `Nota do site (critérios Vexa): ${q.score}/100 — ${weak ? "DEIXANDO A DESEJAR" : "em bom nível"}.${weak && q.issues.length ? ` Pontos a melhorar: ${q.issues.slice(0, 4).join("; ")}.` : ""}`;
}
