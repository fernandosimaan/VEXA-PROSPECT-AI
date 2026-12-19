/**
 * URL pública do CRM para redirecionamentos em route handlers.
 * Atrás do Traefik, `request.url` vem com o endereço interno do container (ex.: 0.0.0.0:3000).
 * Ordem: APP_URL → CRM_DOMAIN (configurados, não forjáveis) → cabeçalhos do proxy → request.url.
 */
export function publicUrl(path: string, req: { url: string; headers: Headers }): URL {
  const app = process.env.APP_URL?.trim();
  if (app) return new URL(path, app);
  const domain = process.env.CRM_DOMAIN?.trim();
  if (domain) return new URL(path, `https://${domain}`);
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (host && !/^0\.0\.0\.0(:\d+)?$/.test(host)) {
    const proto = req.headers.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
    return new URL(path, `${proto.split(",")[0].trim()}://${host.split(",")[0].trim()}`);
  }
  return new URL(path, req.url);
}
