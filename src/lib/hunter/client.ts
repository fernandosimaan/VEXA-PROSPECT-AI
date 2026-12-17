import "server-only";
import { FIELD_MASK, searchResponseSchema } from "@/lib/hunter/places";

const ENDPOINT = "https://places.googleapis.com/v1/places:searchText";

export class PlacesError extends Error {
  constructor(message: string, readonly userMessage: string) {
    super(message);
  }
}

export function placesConfigured(): boolean {
  return Boolean(process.env.GOOGLE_PLACES_API_KEY?.trim());
}

/** Limite mensal de requisições (padrão 900, abaixo das 1.000 gratuitas do SKU Enterprise). */
export function monthlyRequestLimit(): number {
  const n = Number.parseInt(process.env.HUNTER_MONTHLY_REQUEST_LIMIT ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : 900;
}

/** Uma página do Text Search (New). Lança PlacesError com mensagem amigável. */
export async function searchTextPage(opts: { textQuery: string; pageSize: number; pageToken?: string }) {
  const key = process.env.GOOGLE_PLACES_API_KEY?.trim();
  if (!key) throw new PlacesError("missing key", "Chave da Google Places API não configurada (GOOGLE_PLACES_API_KEY).");

  let res: Response;
  try {
    res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": FIELD_MASK },
      body: JSON.stringify({
        textQuery: opts.textQuery,
        pageSize: opts.pageSize,
        languageCode: "pt-BR",
        regionCode: "BR",
        ...(opts.pageToken ? { pageToken: opts.pageToken } : {}),
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch (e) {
    throw new PlacesError(String(e), "Não foi possível conectar à API do Google. Verifique a internet e tente novamente.");
  }

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    const msg =
      res.status === 400 ? "A API do Google recusou a busca (parâmetros inválidos)." :
      res.status === 403 ? "Chave sem permissão: confirme que a Places API (New) está ativada e o faturamento configurado no Google Cloud." :
      res.status === 429 ? "Limite de requisições do Google atingido. Tente mais tarde." :
      "Erro na API do Google. Tente novamente.";
    throw new PlacesError(`HTTP ${res.status}: ${body.slice(0, 300)}`, msg);
  }

  const parsed = searchResponseSchema.safeParse(await res.json().catch(() => null));
  if (!parsed.success) throw new PlacesError("invalid json", "Resposta inesperada da API do Google.");
  return parsed.data;
}
