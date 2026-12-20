import { describe, expect, it } from "vitest";
import { cleanUrl, extractSignals, htmlToText, isMobileBR, isOwnSite, isPrivateIp, pickInternalLinks } from "@/lib/auditor/parse";
import { auditOutputSchema, buildAuditPrompt, buildJustification, deterministicScore, finalScore, sanitizeAudit, scoreBand, type CompanyInput, type SiteSummary } from "@/lib/auditor/audit";
import { toToolSchema } from "@/lib/ai/core";

const company: CompanyInput = {
  name: "Clínica X", segment: "clínica odontológica", city: "Brasília", state: "DF", address: "SQS 1", website: "https://clinicax.com.br",
  phone: "(61) 99999-0000", phone_normalized: "5561999990000", email: null, instagram_url: null, google_maps_url: "https://maps", notes: null, do_not_contact: false,
};
const signals = { title: "Clínica X", description: "Dentista", whatsappLink: true, form: false, instagramLink: "https://instagram.com/x", emails: ["a@x.com"], chatWidget: false, analytics: false, booking: true };
const siteOk: SiteSummary = { status: "ok", finalUrl: "https://clinicax.com.br/", https: true, pages: [{ id: "site:inicio", url: "https://clinicax.com.br/", text: "Implantes e ortodontia" }], signals };
const services = [
  { id: "id-1", name: "Atendimento com IA", description: "Bot", problems_solved: "Demora", target_audience: null },
  { id: "id-2", name: "Automação", description: "n8n", problems_solved: null, target_audience: null },
];

describe("site próprio, URL e telefone", () => {
  it.each([
    ["https://www.instagram.com/cob.odontologia/", false], ["linktr.ee/x", false], ["https://wa.me/5561", false],
    ["https://clinica.com.br", true], ["ianarapinho.odo.br/dentista", true], ["", false], [null, false],
  ])("%s → %s", (u, e) => expect(isOwnSite(u)).toBe(e));
  it("limpa utm", () => expect(cleanUrl("https://a.com/p/?utm_source=google&utm_medium=gmn&x=1")).toBe("https://a.com/p/?x=1"));
  it.each([["5561999990000", true], ["556133334444", false], ["5561899990000", false], [null, false]])("celular %s → %s", (n, e) => expect(isMobileBR(n)).toBe(e));
});

describe("proteção contra endereços internos", () => {
  it.each(["127.0.0.1", "10.0.0.5", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1"])("%s bloqueado", (ip) => expect(isPrivateIp(ip)).toBe(true));
  it.each(["8.8.8.8", "172.32.0.1", "2.25.166.228", "2606:4700::1"])("%s liberado", (ip) => expect(isPrivateIp(ip)).toBe(false));
});

describe("leitura de HTML", () => {
  const html = `<html><head><title>Clínica &amp; Cia</title><meta name="description" content="Dentista em Brasília"><style>.a{}</style>
    <script>var x=1</script></head><body><nav><a href="/sobre">Sobre</a><a href="https://outro.com/contato">x</a><a href="/contato#f">Contato</a><a href="/blog">Blog</a></nav>
    <h1>Implantes</h1><p>Agende sua consulta</p><a href="https://wa.me/5561999990000">WhatsApp</a>
    <a href="https://www.instagram.com/clinicax/">IG</a> contato@clinicax.com.br logo@2x.png <form></form></body></html>`;
  it("texto sem scripts/estilos e com entidades", () => {
    const t = htmlToText(html);
    expect(t).toContain("Implantes");
    expect(t).not.toContain("var x");
    expect(htmlToText("<p>a&ccedil;&atilde;o &#233;</p>")).toBe("ação é");
    expect(htmlToText("x".repeat(50), 10)).toBe("xxxxxxxxxx…");
  });
  it("sinais", () => expect(extractSignals(html)).toMatchObject({ title: "Clínica & Cia", description: "Dentista em Brasília", whatsappLink: true, form: true, instagramLink: "https://www.instagram.com/clinicax/", emails: ["contato@clinicax.com.br"], booking: true }));
  it("links internos úteis, mesmo domínio, sem âncora", () => expect(pickInternalLinks(html, "https://clinicax.com.br/")).toEqual(["https://clinicax.com.br/sobre", "https://clinicax.com.br/contato"]));
});

describe("prompt do Auditor", () => {
  it("lista fontes válidas e catálogo com códigos", () => {
    const { prompt, sources } = buildAuditPrompt(company, siteOk, services);
    expect(sources).toEqual(["crm", "site:sinais", "site:inicio"]);
    expect(prompt).toContain("S1 — Atendimento com IA");
    expect(prompt).toContain("Tipo de telefone: celular");
    expect(prompt).toContain("Implantes e ortodontia");
  });
  it("sem site: só crm", () => {
    const { prompt, sources } = buildAuditPrompt({ ...company, website: "https://instagram.com/x" }, { status: "not_own_site", reason: "rede social" }, services);
    expect(sources).toEqual(["crm"]);
    expect(prompt).toContain("Instagram: https://instagram.com/x");
    expect(prompt).toContain("Não lido: rede social");
  });
  it("schema vira ferramenta válida, com os campos decisivos primeiro e obrigatórios", () => {
    const t = toToolSchema(auditOutputSchema) as { type: string; required: string[]; properties: Record<string, unknown> };
    expect(t.type).toBe("object");
    expect(t.required).toEqual(expect.arrayContaining(["fit_score", "fit_justification", "recommended_service", "confidence", "summary"]));
    expect(Object.keys(t.properties).slice(0, 3)).toEqual(["fit_score", "fit_justification", "recommended_service"]);
  });
  it("resposta longa ou sem listas finais não invalida a análise (já foi paga)", () => {
    const r = auditOutputSchema.parse({ fit_score: 70, fit_justification: "x".repeat(800), recommended_service: "S1", confidence: 0.7, summary: "y".repeat(1200), observed_facts: Array.from({ length: 12 }, () => ({ fact: "f", source: "crm" })) });
    expect(r.fit_justification).toHaveLength(500);
    expect(r.summary).toHaveLength(900);
    expect(r.observed_facts).toHaveLength(8);
    expect(r.hypotheses).toEqual([]);
    expect(r.opportunities).toEqual([]);
  });
});

describe("saneamento da resposta", () => {
  const out = auditOutputSchema.parse({
    summary: "s", observed_facts: [{ fact: "a", source: "crm" }, { fact: "b", source: "site:inventado" }],
    hypotheses: [{ hypothesis: "h", based_on: "b" }], opportunities: [{ service: "S2", reason: "r" }, { service: "S9", reason: "x" }],
    recommended_service: "S1", confidence: 0.678, fit_score: 70, fit_justification: "j",
  });
  it("remove fonte e serviço inventados; recomendado precisa estar nas oportunidades", () => {
    const s = sanitizeAudit(out, ["crm"], services);
    expect(s.observed_facts).toEqual([{ fact: "a", source: "crm" }]);
    expect(s.opportunities).toEqual([{ service_id: "id-2", service_name: "Automação", reason: "r" }]);
    expect(s.recommended_service_id).toBe("id-2");
    expect(s.confidence).toBe(0.68);
    expect(s.dropped).toEqual({ facts: 1, opportunities: 1 });
  });
  it("none sem oportunidades → nulo", () => expect(sanitizeAudit({ ...out, opportunities: [], recommended_service: "none" }, ["crm"], services).recommended_service_id).toBeNull());
});

describe("Lead Scoring", () => {
  it("empresa completa", () => {
    const d = deterministicScore({ ...company, address: "x" }, siteOk);
    expect(d.score).toBe(30 + 20 + 5 + 15 + 10 + 10 + 5 + 5);
  });
  it("sem site, fixo, Instagram no campo site", () => {
    const d = deterministicScore({ ...company, website: "https://instagram.com/x", phone_normalized: "556133334444", address: null }, { status: "not_own_site", reason: "" });
    expect(d.score).toBe(10 + 15 + 5);
  });
  it("site fora do ar vale pouco", () => expect(deterministicScore({ ...company, address: null, segment: null }, { status: "error", reason: "" }).score).toBe(30 + 5));
  it("final 40/60 e não contatar zera", () => {
    expect(finalScore(50, 80, false)).toBe(68);
    expect(finalScore(100, 100, true)).toBe(0);
  });
  it("faixas", () => {
    expect(scoreBand(75).label).toBe("Quente");
    expect(scoreBand(50).label).toBe("Morno");
    expect(scoreBand(10).label).toBe("Frio");
    expect(scoreBand(null).label).toBe("Sem nota");
  });
  it("justificativa cita o que falta", () => {
    const d = deterministicScore({ ...company, address: null }, siteOk);
    expect(buildJustification(d, { fit_score: 80, fit_justification: "bom" }, false)).toMatch(/faltam: endereço.*80\/100: bom/);
    expect(buildJustification(d, { fit_score: 80, fit_justification: "bom" }, true)).toMatch(/não contatar/);
  });
});
