import { z } from "zod";
import { normalizeDomain, normalizePhone } from "@/lib/crm/validation";

// Tipos e conversões puras da Google Places API (New) — Text Search. Testadas em tests/unit/hunter.test.ts.

export const MAX_RESULTS_PER_QUERY = 60; // limite da API (3 páginas de 20)
export const PAGE_SIZE = 20;

/** Campos pedidos. Telefone e site fazem a chamada ser cobrada como "Text Search Enterprise". */
export const FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.addressComponents",
  "places.googleMapsUri",
  "places.primaryType",
  "places.businessStatus",
  "places.nationalPhoneNumber",
  "places.internationalPhoneNumber",
  "places.websiteUri",
  "nextPageToken",
].join(",");

const addressComponent = z.object({
  longText: z.string().optional(),
  shortText: z.string().optional(),
  types: z.array(z.string()).default([]),
});

export const placeSchema = z.object({
  id: z.string().min(1),
  displayName: z.object({ text: z.string() }).partial().optional(),
  formattedAddress: z.string().optional(),
  addressComponents: z.array(addressComponent).optional(),
  googleMapsUri: z.string().optional(),
  primaryType: z.string().optional(),
  businessStatus: z.string().optional(),
  nationalPhoneNumber: z.string().optional(),
  internationalPhoneNumber: z.string().optional(),
  websiteUri: z.string().optional(),
});
export type Place = z.infer<typeof placeSchema>;

export const searchResponseSchema = z.object({
  places: z.array(z.unknown()).optional().default([]),
  nextPageToken: z.string().optional(),
});

export function buildTextQuery(segment: string, location: string): string {
  return `${segment.trim()} em ${location.trim()}`.replace(/\s+/g, " ");
}

/** Quantas requisições (páginas) serão necessárias para a quantidade pedida. */
export function pagesFor(target: number): number {
  const t = Math.max(1, Math.min(MAX_RESULTS_PER_QUERY, Math.floor(target)));
  return Math.ceil(t / PAGE_SIZE);
}

function component(p: Place, type: string) {
  return p.addressComponents?.find((c) => c.types.includes(type));
}

const httpUrl = (v: string | undefined) => (v && /^https?:\/\//i.test(v) ? v.slice(0, 300) : null);

export type CompanyFromPlace = {
  name: string;
  address: string | null;
  city: string | null;
  state: string | null;
  phone: string | null;
  website: string | null;
  google_maps_url: string | null;
  segment: string | null;
  source: "google_places";
  source_id: string;
  status: "new";
};

/** Converte um resultado do Google em dados de empresa do CRM. Retorna null se inválido ou fechado. */
export function mapPlace(raw: unknown, segment: string | null): CompanyFromPlace | null {
  const parsed = placeSchema.safeParse(raw);
  if (!parsed.success) return null;
  const p = parsed.data;
  const name = p.displayName?.text?.trim();
  if (!name) return null;
  if (p.businessStatus === "CLOSED_PERMANENTLY") return null;

  const city = component(p, "administrative_area_level_2")?.longText ?? component(p, "locality")?.longText ?? null;
  const stateShort = component(p, "administrative_area_level_1")?.shortText ?? null;

  return {
    name: name.slice(0, 200),
    address: p.formattedAddress?.slice(0, 300) ?? null,
    city: city?.slice(0, 100) ?? null,
    state: stateShort && /^[A-Z]{2}$/.test(stateShort) ? stateShort : null,
    phone: (p.nationalPhoneNumber ?? p.internationalPhoneNumber)?.slice(0, 30) ?? null,
    website: httpUrl(p.websiteUri),
    google_maps_url: httpUrl(p.googleMapsUri),
    segment: segment?.slice(0, 100) ?? null,
    source: "google_places",
    source_id: p.id,
    status: "new",
  };
}

export type Existing = { id: string; source: string; source_id: string | null; website_domain: string | null; phone_normalized: string | null };

/**
 * Separa novos e já existentes (regra 4.3): 1) ID de origem, 2) domínio do site, 3) telefone normalizado.
 * Nunca junta empresas só pelo nome. Também remove repetidos dentro do próprio lote.
 */
export function partitionNew(candidates: CompanyFromPlace[], existing: Existing[]) {
  const bySource = new Map(existing.filter((e) => e.source === "google_places" && e.source_id).map((e) => [e.source_id!, e.id]));
  const byDomain = new Map(existing.filter((e) => e.website_domain).map((e) => [e.website_domain!, e.id]));
  const byPhone = new Map(existing.filter((e) => e.phone_normalized).map((e) => [e.phone_normalized!, e.id]));

  const toInsert: CompanyFromPlace[] = [];
  const matchedIds = new Set<string>();
  const seen = new Set<string>();

  for (const c of candidates) {
    if (seen.has(c.source_id)) continue;
    seen.add(c.source_id);
    const domain = normalizeDomain(c.website);
    const phone = normalizePhone(c.phone);
    const hit = bySource.get(c.source_id) ?? (domain ? byDomain.get(domain) : undefined) ?? (phone ? byPhone.get(phone) : undefined);
    if (hit) {
      matchedIds.add(hit);
      continue;
    }
    // Duplicata dentro do mesmo lote (mesmo site/telefone em dois resultados do Google)
    const dupInBatch = toInsert.some(
      (t) => (domain && normalizeDomain(t.website) === domain) || (phone && normalizePhone(t.phone) === phone),
    );
    if (dupInBatch) continue;
    toInsert.push(c);
  }
  return { toInsert, matchedIds: [...matchedIds] };
}
