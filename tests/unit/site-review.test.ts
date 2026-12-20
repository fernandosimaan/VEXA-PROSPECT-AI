import { describe, expect, it } from "vitest";
import { extractSharedLink, summarizeSite } from "@/lib/bot/site-review";

describe("link enviado pelo cliente", () => {
  it.each([
    ["meu site é www.francaecosta.com.br", "https://francaecosta.com.br"],
    ["https://clinicaboa.com/servicos.", "https://clinicaboa.com/servicos"],
    ["dá uma olhada: odontomaxx.com.br/contato, valeu", "https://odontomaxx.com.br/contato"],
    ["https://www.loja.store", "https://loja.store"],
  ])("%s → %s", (text, url) => expect(extractSharedLink(text)).toEqual({ kind: "site", url }));
  it("instagram por link ou @ (com contexto)", () => {
    expect(extractSharedLink("instagram.com/franca.costa")).toEqual({ kind: "instagram", handle: "franca.costa" });
    expect(extractSharedLink("nosso insta é @francaecosta")).toEqual({ kind: "instagram", handle: "francaecosta" });
  });
  it("ignora e-mail, WhatsApp, Maps e texto comum", () => {
    for (const t of ["meu email é joao@empresa.com.br", "wa.me/5561999998888", "https://maps.app.goo.gl/abc", "tudo bem? obrigado", "@fulano"]) expect(extractSharedLink(t)).toBeNull();
  });
});

describe("resumo do site (fatos para a IA)", () => {
  const ok = {
    status: "ok" as const, finalUrl: "https://x.com.br/", https: false, loadMs: 5200, htmlKb: 300,
    pages: [{ id: "site:inicio", url: "https://x.com.br/", text: "Esquadrias de alumínio em Brasília. Orçamento." }],
    signals: { title: "França & Costa", description: null, whatsappLink: false, form: true, instagramLink: null, emails: [], chatWidget: false, analytics: false, booking: false, viewport: false, h1: null, images: 10, imagesNoAlt: 7 },
  };
  it("lista só fatos verificados, com os pontos fracos destacados", () => {
    const s = summarizeSite("https://x.com.br", ok);
    for (const t of ["SEM HTTPS", "Lento: a página inicial levou 5.2 s", "NÃO está adaptado para celular", "SEM descrição para o Google", "SEM botão de WhatsApp", "Tem formulário", "SEM medição", "7 de 10 imagens", "Esquadrias de alumínio"]) expect(s).toContain(t);
    expect(s.length).toBeLessThanOrEqual(3500);
  });
  it("site que não abre vira ponto de atenção", () => {
    expect(summarizeSite("https://y.com", { status: "error", reason: "Site não abriu (HTTP 500)." })).toMatch(/NÃO abriu na verificação \(HTTP 500\)/);
  });
});
