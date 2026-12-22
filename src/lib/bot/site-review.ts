import { siteQuality, siteQualityLine } from "@/lib/auditor/site-quality";
// Avaliação rápida de site/perfil enviado pelo cliente no WhatsApp. A leitura do site reutiliza o Auditor
// (mesmas proteções: só http/https, portas 80/443, bloqueio de IP interno, limite de tempo e tamanho).
import type { SiteRead } from "@/lib/auditor/site";

export type SharedLink = { kind: "site"; url: string } | { kind: "instagram"; handle: string };

const IGNORE = /(^|\.)(wa\.me|whatsapp\.com|google\.[a-z.]+|goo\.gl|maps\.app\.goo\.gl|youtube\.com|youtu\.be|facebook\.com|fb\.com|linktr\.ee|tiktok\.com)$/i;
const TLDS = new Set(["com", "net", "org", "br", "io", "app", "site", "online", "store", "shop", "dev", "tech", "med", "adv", "eng", "art", "blog", "info", "biz", "co", "me", "digital", "agency", "studio"]);

/** Primeiro site ou perfil do Instagram citado no texto (ignora WhatsApp, Maps, e-mails e redes sem análise). */
export function extractSharedLink(text: string): SharedLink | null {
  const t = text.replace(/[\u200B-\u200D\uFEFF]/g, " ");
  const insta = t.match(/instagram\.com\/([A-Za-z0-9_.]{2,30})/i) ?? (/insta|instagram|perfil/i.test(t) ? t.match(/(?:^|\s)@([A-Za-z0-9_.]{2,30})\b/) : null);
  if (insta) return { kind: "instagram", handle: insta[1].replace(/\.$/, "") };
  const re = /(?:https?:\/\/)?(?:www\.)?((?:[a-z0-9-]+\.)+[a-z]{2,})(?![a-z0-9-])(\/[^\s<>"')]*)?/gi;
  for (const m of t.matchAll(re)) {
    const before = t[(m.index ?? 0) - 1];
    if (before === "@") continue; // e-mail
    const host = m[1].toLowerCase();
    const labels = host.split(".");
    const tld = labels.at(-1)!;
    const known = TLDS.has(tld) || (tld.length === 2 && TLDS.has(labels.at(-2) ?? ""));
    if (!known || IGNORE.test(host)) continue;
    const path = (m[2] ?? "").replace(/[.,;:!?]+$/, "");
    return { kind: "site", url: `https://${host}${path}` };
  }
  return null;
}

/** Fatos verificados do site, em linhas curtas, para a IA apontar melhorias sem inventar. */
export function summarizeSite(url: string, read: SiteRead): string {
  if (read.status !== "ok") {
    return read.status === "error"
      ? `Site ${url}: NÃO abriu na verificação (${read.reason.replace(/^Site não abriu \(|\)\.?$/g, "")}). Isso já é um ponto de atenção: o cliente pode estar perdendo visitas.`
      : `Endereço ${url}: ${read.reason}`;
  }
  const s = read.signals;
  const facts: string[] = [`Site analisado: ${read.finalUrl}`, siteQualityLine(siteQuality(read)) ?? ""];
  facts.push(read.https ? "Tem HTTPS (cadeado)." : "SEM HTTPS (navegador mostra 'não seguro').");
  if (read.loadMs != null) facts.push(read.loadMs > 4000 ? `Lento: a página inicial levou ${(read.loadMs / 1000).toFixed(1)} s para responder.` : `Respondeu em ${(read.loadMs / 1000).toFixed(1)} s.`);
  if (s.viewport === false) facts.push("NÃO está adaptado para celular (sem meta viewport).");
  facts.push(s.title ? `Título no Google: "${s.title.slice(0, 90)}"` : "SEM título de página (prejudica o Google).");
  facts.push(s.description ? "Tem descrição para o Google." : "SEM descrição para o Google (meta description).");
  if (s.h1 === null) facts.push("Sem título principal (H1) na página inicial.");
  facts.push(s.whatsappLink ? "Tem botão/link de WhatsApp." : "SEM botão de WhatsApp.");
  facts.push(s.form ? "Tem formulário de contato." : "SEM formulário de contato.");
  facts.push(s.booking ? "Tem agendamento online." : "Sem agendamento online.");
  facts.push(s.chatWidget ? "Tem chat no site." : "Sem chat/atendimento automático no site.");
  facts.push(s.analytics ? "Tem medição (Google Analytics/Tag Manager/Pixel)." : "SEM medição de visitas/conversões (Analytics/Pixel).");
  if (s.images && s.imagesNoAlt) facts.push(`${s.imagesNoAlt} de ${s.images} imagens sem texto alternativo (SEO/acessibilidade).`);
  const home = read.pages[0]?.text ?? "";
  if (home) facts.push(`Trecho do conteúdo: ${home.replace(/\s+/g, " ").slice(0, 600)}`);
  return facts.join("\n").slice(0, 3500);
}
