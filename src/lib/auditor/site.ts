import "server-only";
import { lookup } from "node:dns/promises";
import { cleanUrl, extractSignals, htmlToText, isOwnSite, isPrivateIp, pickInternalLinks, type SiteSignals } from "@/lib/auditor/parse";

export type SitePage = { id: string; url: string; text: string };
export type SiteRead =
  | { status: "ok"; finalUrl: string; https: boolean; pages: SitePage[]; signals: SiteSignals; loadMs?: number; htmlKb?: number }
  | { status: "no_site" | "not_own_site" | "error"; reason: string };

const MAX_BYTES = 1_500_000;
const UA = "Mozilla/5.0 (compatible; VexaProspectBot/1.0; +https://crm.vexaflows.com)";

async function assertPublicHost(url: URL) {
  if (!/^https?:$/.test(url.protocol)) throw new Error("protocolo não permitido");
  if (url.port && !["80", "443"].includes(url.port)) throw new Error("porta não permitida");
  const addrs = await lookup(url.hostname, { all: true });
  if (addrs.length === 0 || addrs.some((a) => isPrivateIp(a.address))) throw new Error("endereço interno bloqueado");
}

/** Baixa uma página HTML com limites (tempo, tamanho, redirecionamentos) e checagem de IP a cada salto. */
async function fetchHtml(start: string): Promise<{ url: string; html: string }> {
  let url = new URL(start);
  for (let hop = 0; hop < 4; hop++) {
    await assertPublicHost(url);
    const res = await fetch(url, {
      redirect: "manual",
      headers: { "user-agent": UA, accept: "text/html,application/xhtml+xml", "accept-language": "pt-BR,pt;q=0.9" },
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      url = new URL(res.headers.get("location")!, url);
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    if (!/text\/html|xhtml/i.test(res.headers.get("content-type") ?? "")) throw new Error("não é página HTML");
    const reader = res.body?.getReader();
    if (!reader) throw new Error("sem conteúdo");
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) { await reader.cancel(); break; }
      chunks.push(value);
    }
    return { url: url.toString(), html: new TextDecoder("utf-8", { fatal: false }).decode(Buffer.concat(chunks)) };
  }
  throw new Error("redirecionamentos demais");
}

/** Lê o site próprio da empresa: página inicial + até 2 internas. Nunca lança erro. */
export async function readCompanySite(website: string | null | undefined): Promise<SiteRead> {
  if (!website?.trim()) return { status: "no_site", reason: "Empresa sem site cadastrado." };
  if (!isOwnSite(website)) return { status: "not_own_site", reason: "O 'site' cadastrado é rede social ou agregador de links." };
  const start = cleanUrl(/^https?:\/\//i.test(website) ? website : `https://${website}`);
  try {
    const t0 = Date.now();
    const home = await fetchHtml(start);
    const loadMs = Date.now() - t0;
    const pages: SitePage[] = [{ id: "site:inicio", url: home.url, text: htmlToText(home.html, 5000) }];
    const signals = extractSignals(home.html);
    for (const link of pickInternalLinks(home.html, home.url, 2)) {
      try {
        const p = await fetchHtml(link);
        pages.push({ id: `site:${new URL(p.url).pathname}`, url: p.url, text: htmlToText(p.html, 2500) });
        const s = extractSignals(p.html);
        signals.whatsappLink ||= s.whatsappLink;
        signals.form ||= s.form;
        signals.instagramLink ??= s.instagramLink;
        signals.booking ||= s.booking;
        signals.emails = [...new Set([...signals.emails, ...s.emails])].slice(0, 3);
      } catch { /* página interna opcional */ }
    }
    return { status: "ok", finalUrl: home.url, https: home.url.startsWith("https://"), pages, signals, loadMs, htmlKb: Math.round(home.html.length / 1024) };
  } catch (err) {
    return { status: "error", reason: `Site não abriu (${err instanceof Error ? err.message : "erro"}).` };
  }
}
