import { describe, expect, it } from "vitest";
import { buildTextQuery, mapPlace, pagesFor, partitionNew, type Existing } from "@/lib/hunter/places";

const place = {
  id: "ChIJ123",
  displayName: { text: "Clínica Sorriso" },
  formattedAddress: "SCLS 405, Asa Sul, Brasília - DF, 70239-000, Brasil",
  addressComponents: [
    { longText: "Brasília", shortText: "Brasília", types: ["administrative_area_level_2", "political"] },
    { longText: "Distrito Federal", shortText: "DF", types: ["administrative_area_level_1", "political"] },
  ],
  googleMapsUri: "https://maps.google.com/?cid=123",
  businessStatus: "OPERATIONAL",
  nationalPhoneNumber: "(61) 3333-4444",
  websiteUri: "https://www.clinicasorriso.com.br/",
};

describe("mapPlace", () => {
  it("converte resultado do Google em empresa", () => {
    expect(mapPlace(place, "dentista")).toEqual({
      name: "Clínica Sorriso", address: place.formattedAddress, city: "Brasília", state: "DF",
      phone: "(61) 3333-4444", website: "https://www.clinicasorriso.com.br/", google_maps_url: "https://maps.google.com/?cid=123",
      segment: "dentista", source: "google_places", source_id: "ChIJ123", status: "new",
    });
  });
  it("ignora fechados permanentemente, sem nome ou inválidos", () => {
    expect(mapPlace({ ...place, businessStatus: "CLOSED_PERMANENTLY" }, null)).toBeNull();
    expect(mapPlace({ ...place, displayName: { text: " " } }, null)).toBeNull();
    expect(mapPlace({ foo: 1 }, null)).toBeNull();
  });
  it("descarta URLs não http e UF inválida; usa telefone internacional se faltar o nacional", () => {
    const m = mapPlace({ ...place, websiteUri: "javascript:x", nationalPhoneNumber: undefined, internationalPhoneNumber: "+55 61 3333-4444",
      addressComponents: [{ longText: "Brasília", shortText: "Distrito Federal", types: ["administrative_area_level_1"] }] }, null);
    expect(m?.website).toBeNull();
    expect(m?.state).toBeNull();
    expect(m?.phone).toBe("+55 61 3333-4444");
  });
});

describe("consulta e páginas", () => {
  it("monta a busca", () => expect(buildTextQuery(" dentista ", " Asa Sul,  Brasília ")).toBe("dentista em Asa Sul, Brasília"));
  it.each([[1, 1], [20, 1], [21, 2], [60, 3], [500, 3], [0, 1]])("%i resultados → %i páginas", (t, p) => expect(pagesFor(t)).toBe(p));
});

describe("partitionNew (deduplicação 4.3)", () => {
  const c = (id: string, website: string | null, phone: string | null, name = "X") =>
    ({ ...mapPlace({ ...place, id, displayName: { text: name }, websiteUri: website ?? undefined, nationalPhoneNumber: phone ?? undefined }, "s")! });
  const existing: Existing[] = [
    { id: "e1", source: "google_places", source_id: "G1", website_domain: null, phone_normalized: null },
    { id: "e2", source: "manual", source_id: null, website_domain: "loja.com.br", phone_normalized: null },
    { id: "e3", source: "manual", source_id: null, website_domain: null, phone_normalized: "556199990000" },
  ];
  it("casa por ID de origem, domínio e telefone; insere o resto", () => {
    const r = partitionNew([
      c("G1", null, null),
      c("G2", "https://www.loja.com.br/contato", null),
      c("G3", null, "(61) 9999-0000"),
      c("G4", "https://nova.com", "(61) 1111-2222"),
    ], existing);
    expect(r.matchedIds.sort()).toEqual(["e1", "e2", "e3"]);
    expect(r.toInsert.map((x) => x.source_id)).toEqual(["G4"]);
  });
  it("não junta empresas só pelo nome igual", () => {
    const r = partitionNew([c("G5", null, null, "Padaria Central"), c("G6", null, null, "Padaria Central")], []);
    expect(r.toInsert).toHaveLength(2);
  });
  it("remove repetidos no mesmo lote (mesmo ID ou mesmo site)", () => {
    const r = partitionNew([c("G7", "https://a.com", null), c("G7", "https://a.com", null), c("G8", "http://www.a.com/x", null)], []);
    expect(r.toInsert.map((x) => x.source_id)).toEqual(["G7"]);
  });
});
