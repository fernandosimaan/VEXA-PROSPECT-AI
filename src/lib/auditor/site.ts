import "server-only";
import { lookup as dnsLookup, type LookupAddress, type LookupOptions } from "node:dns";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import { brotliDecompressSync, gunzipSync, inflateSync } from "node:zlib";
import { cleanUrl, extractSignals, htmlToText, isOwnSite, isPrivateIp, pickInternalLinks, type SiteSignals } from "@/lib/auditor/parse";

export type SitePage = { id: string; url: string; text: string };
export type SiteRead =
  | { status: "ok"; finalUrl: string; https: boolean; pages: SitePage[]; signals: SiteSignals; loadMs?: number; htmlKb?: number }
  | { status: "no_site" | "not_own_site" | "error"; reason: string };

const MAX_BYTES = 1_500_000;
const UA = "Mozilla/5.0 (compatible; VexaProspectBot/1.0; +https://crm.vexaflows.com)";

/**
 * Resolve o nome e recusa endereços internos NO MOMENTO DA CONEXÃO (o socket usa exatamente o IP verificado),
 * o que fecha o ataque de "DNS rebinding" (responder um IP público na checagem e um interno na conexão).
 */
export function makeSafeLookup(resolve: typeof dnsLookup = dnsLookup) {
  return (hostname: string, options: LookupOptions, cb: (err: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void) => {
    resolve(hostname, { ...options, all: true }, (err, addrs) => {
      if (err) return cb(err, "");
      const list = (Array.isArray(addrs) ? addrs : [{ address: String(addrs), family: 4 }]) as LookupAddress[];
      if (list.length === 0 || list.some((x) => isPrivateIp(x.address))) {
        return cb(Object.assign(new Error("endereço interno bloqueado"), { code: "EBLOCKED" }), "");
      }
      if (options.all) cb(null, list);
      else cb(null, list[0].address, list[0].family);
    });
  };
}
const safeLookup = makeSafeLookup();

function assertPublicUrl(url: URL) {
  if (!/^https?:$/.test(url.protocol)) throw new Error("protocolo não permitido");
  if (url.port && !["80", "443"].includes(url.port)) throw new Error("porta não permitida");
  if (url.username || url.password) throw new Error("endereço com credenciais não permitido");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  // IP literal não passa pelo lookup: verifica aqui
  if (isIP(host) && isPrivateIp(host)) throw new Error("endereço interno bloqueado");
  if (/^(localhost|.*\.local|.*\.internal|.*\.localhost)$/i.test(host)) throw new Error("endereço interno bloqueado");
}

type RawResponse = { status: number; location: string | null; contentType: string; encoding: string; body: Buffer };

/** Um GET com o IP fixado pelo lookup seguro, tempo e tamanho limitados (sem seguir redirecionamentos). */
function rawGet(url: URL): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    const mod = url.protocol === "https:" ? https : http;
    const req = mod.request(url, {
      method: "GET", lookup: safeLookup, timeout: 10_000,
      headers: { "user-agent": UA, accept: "text/html,application/xhtml+xml", "accept-language": "pt-BR,pt;q=0.9", "accept-encoding": "gzip, deflate, br" },
    }, (res) => {
      const chunks: Buffer[] = [];
      let size = 0;
      res.on("data", (c: Buffer) => {
        size += c.length;
        if (size > MAX_BYTES) { res.destroy(); return; }
        chunks.push(c);
      });
      res.on("close", () => resolve({
        status: res.statusCode ?? 0, location: typeof res.headers.location === "string" ? res.headers.location : null,
        contentType: String(res.headers["content-type"] ?? ""), encoding: String(res.headers["content-encoding"] ?? ""), body: Buffer.concat(chunks),
      }));
      res.on("error", reject);
    });
    req.on("timeout", () => req.destroy(new Error("tempo esgotado")));
    req.on("error", reject);
    req.end();
  });
}

function decode(r: RawResponse): string {
  const opts = { maxOutputLength: MAX_BYTES * 4 }; // evita "bomba de compressão"
  let buf = r.body;
  try {
    if (/\bgzip\b/i.test(r.encoding)) buf = gunzipSync(buf, opts);
    else if (/\bdeflate\b/i.test(r.encoding)) buf = inflateSync(buf, opts);
    else if (/\bbr\b/i.test(r.encoding)) buf = brotliDecompressSync(buf, opts);
  } catch { /* conteúdo truncado pelo limite: usa o que veio */ }
  return new TextDecoder("utf-8", { fatal: false }).decode(buf);
}

/** Baixa uma página HTML com limites (tempo, tamanho, redirecionamentos) e checagem de IP a cada salto e a cada conexão. */
async function fetchHtml(start: string): Promise<{ url: string; html: string }> {
  let url = new URL(start);
  for (let hop = 0; hop < 4; hop++) {
    assertPublicUrl(url);
    const res = await rawGet(url);
    if (res.status >= 300 && res.status < 400 && res.location) {
      url = new URL(res.location, url);
      continue;
    }
    if (res.status < 200 || res.status >= 300) throw new Error(`HTTP ${res.status}`);
    if (!/text\/html|xhtml/i.test(res.contentType)) throw new Error("não é página HTML");
    return { url: url.toString(), html: decode(res) };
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
