// Leitura de sites e sinais — funções puras (testadas em tests/unit/auditor.test.ts).

/** Domínios que não são "site próprio": redes sociais, agregadores de link, mensageiros, Google. */
const NOT_OWN_SITE = [
  "instagram.com", "facebook.com", "fb.com", "linktr.ee", "linktree.com", "wa.me", "whatsapp.com", "api.whatsapp.com",
  "tiktok.com", "youtube.com", "twitter.com", "x.com", "linkedin.com", "google.com", "goo.gl", "g.page", "bit.ly",
  "beacons.ai", "bio.link", "doctoralia.com.br",
];

export function hostOf(url: string): string | null {
  try {
    const u = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    return u.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

export function isOwnSite(url: string | null | undefined): boolean {
  if (!url) return false;
  const h = hostOf(url);
  if (!h) return false;
  return !NOT_OWN_SITE.some((d) => h === d || h.endsWith(`.${d}`));
}

export function isInstagram(url: string | null | undefined): boolean {
  const h = url ? hostOf(url) : null;
  return h === "instagram.com" || Boolean(h?.endsWith(".instagram.com"));
}

/** Remove parâmetros de rastreamento (utm_*, gclid, fbclid). */
export function cleanUrl(url: string): string {
  try {
    const u = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    [...u.searchParams.keys()].filter((k) => /^utm_|^gclid$|^fbclid$/i.test(k)).forEach((k) => u.searchParams.delete(k));
    u.hash = "";
    return u.toString();
  } catch {
    return url;
  }
}

/** Celular brasileiro: 55 + DDD + 9 + 8 dígitos (formato de normalizePhone). */
export function isMobileBR(normalized: string | null | undefined): boolean {
  return /^55\d{2}9\d{8}$/.test(normalized ?? "");
}

/** IP privado/reservado (bloqueia leitura de endereços internos — proteção SSRF). */
export function isPrivateIp(ip: string): boolean {
  const v4 = ip.replace(/^::ffff:/i, "");
  const m = v4.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const s = ip.toLowerCase();
  return s === "::" || s === "::1" || s.startsWith("fc") || s.startsWith("fd") || s.startsWith("fe80");
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ccedil: "ç", atilde: "ã", otilde: "õ", aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú", acirc: "â", ecirc: "ê", ocirc: "ô" };
function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(Number.parseInt(h, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
}

/** HTML → texto legível (sem scripts, estilos, menus repetidos em excesso). */
export function htmlToText(html: string, maxChars = 6000): string {
  const text = decodeEntities(
    html
      .replace(/<(script|style|noscript|svg|template|iframe)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/section|\/tr)\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t\f\v\r]+/g, " ")
    .replace(/\n\s*/g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
  return text.length > maxChars ? `${text.slice(0, maxChars)}…` : text;
}

export type SiteSignals = {
  title: string | null;
  description: string | null;
  whatsappLink: boolean;
  form: boolean;
  instagramLink: string | null;
  emails: string[];
  chatWidget: boolean;
  analytics: boolean;
  booking: boolean;
  /** adaptado ao celular (meta viewport) */
  viewport?: boolean;
  h1?: string | null;
  images?: number;
  imagesNoAlt?: number;
};

export function extractSignals(html: string): SiteSignals {
  const pick = (re: RegExp) => decodeEntities(html.match(re)?.[1]?.trim() ?? "") || null;
  const insta = html.match(/https?:\/\/(?:www\.)?instagram\.com\/[A-Za-z0-9_.]+\/?/i)?.[0] ?? null;
  const emails = [...new Set((html.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) ?? [])
    .map((e) => e.toLowerCase()).filter((e) => !/\.(png|jpe?g|gif|webp|svg)$/.test(e) && !e.includes("sentry") && !e.includes("example")))].slice(0, 3);
  return {
    title: pick(/<title[^>]*>([\s\S]*?)<\/title>/i),
    description: pick(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) ?? pick(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i),
    whatsappLink: /wa\.me\/|api\.whatsapp\.com|whatsapp:\/\/|web\.whatsapp\.com/i.test(html),
    form: /<form[\s>]/i.test(html),
    instagramLink: insta,
    emails,
    chatWidget: /tawk\.to|jivochat|crisp\.chat|intercom|zendesk|hubspot|manychat|blip\.ai|kommo|octadesk|zenvia/i.test(html),
    analytics: /googletagmanager|gtag\(|google-analytics|fbq\(|facebook\.net\/.*fbevents/i.test(html),
    booking: /agend|marcar (sua )?consulta|calendly|doctoralia|booking/i.test(html),
    viewport: /<meta[^>]+name=["']viewport["']/i.test(html),
    h1: decodeEntities((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()).slice(0, 160) || null,
    images: (html.match(/<img\b/gi) ?? []).length,
    imagesNoAlt: (html.match(/<img\b(?![^>]*\balt=["'][^"']+["'])[^>]*>/gi) ?? []).length,
  };
}

/** Até `max` links internos úteis (sobre, contato, serviços, tratamentos...), no mesmo domínio. */
export function pickInternalLinks(html: string, baseUrl: string, max = 2): string[] {
  let base: URL;
  try { base = new URL(baseUrl); } catch { return []; }
  const wanted = /sobre|quem-somos|institucional|contato|fale-conosco|servi[cç]os|tratamentos|especialidades|solu[cç][oõ]es|produtos/i;
  const out: string[] = [];
  for (const m of html.matchAll(/<a[^>]+href=["']([^"']+)["']/gi)) {
    let u: URL;
    try { u = new URL(m[1], base); } catch { continue; }
    if (!/^https?:$/.test(u.protocol) || u.hostname.replace(/^www\./, "") !== base.hostname.replace(/^www\./, "")) continue;
    if (!wanted.test(u.pathname) || /\.(pdf|jpe?g|png|zip)$/i.test(u.pathname)) continue;
    u.hash = "";
    const s = u.toString();
    if (s !== base.toString() && !out.includes(s)) out.push(s);
    if (out.length >= max) break;
  }
  return out;
}
