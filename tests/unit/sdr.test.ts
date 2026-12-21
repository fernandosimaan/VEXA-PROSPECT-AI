import { describe, expect, it } from "vitest";
import { buildSdrPrompt, channelWarning, checkMessage, editOutreachSchema, mailtoLink, pickChannel, sdrOutputSchema, serviceIdFromCode, whatsappLink } from "@/lib/sdr/sdr";
import { toToolSchema } from "@/lib/ai/core";

describe("canal", () => {
  it("celular → WhatsApp; fixo com e-mail → e-mail; só fixo → ligação", () => {
    expect(pickChannel({ phone_normalized: "5561999990000", email: "a@b.com" })).toBe("whatsapp");
    expect(pickChannel({ phone_normalized: "556133334444", email: "a@b.com" })).toBe("email");
    expect(pickChannel({ phone_normalized: "556133334444", email: null })).toBe("phone");
    expect(pickChannel({ phone_normalized: null, email: null })).toBe("phone");
  });
});

describe("prompt", () => {
  const p = buildSdrPrompt({
    company: { name: "Clínica X", segment: "odonto", city: "Brasília" },
    audit: { summary: "Clínica com site", observed_facts: [{ fact: "Tem botão de WhatsApp", source: "site:sinais" }], hypotheses: [{ hypothesis: "Atendimento manual", based_on: "x" }],
      opportunities: [{ service_id: "b", service_name: "Atendimento com IA", reason: "volume" }], recommended_service_id: "b" },
    services: [{ id: "a", name: "Automação", description: "n8n", problems_solved: null, deliverables: null }, { id: "b", name: "Atendimento com IA", description: "bot", problems_solved: "demora", deliverables: "bot" }],
    channel: "whatsapp", sender: "Fernando",
  });
  it("traz remetente, regra do canal, fatos, hipóteses e recomendado", () => {
    expect(p).toContain("Remetente: Fernando, da Vexa Flows.");
    expect(p).toContain("Canal: WhatsApp");
    expect(p).toContain("- Tem botão de WhatsApp");
    expect(p).toContain("- Atendimento manual");
    expect(p).toContain("S2 — Atendimento com IA [recomendado pela auditoria]");
  });
  it("campos internos longos são cortados, não invalidam a resposta (caso real: next_action com mais de 300 caracteres)", () => {
    const out = sdrOutputSchema.parse({
      diagnosis: "d".repeat(900), service: "S1", subject: "", message: "Oi! Como vocês atendem fora do horário?",
      qualification_questions: ["a", "b", "c", "d", "e", "f"], next_action: "n".repeat(420),
    });
    expect(out.next_action).toHaveLength(300);
    expect(out.diagnosis).toHaveLength(700);
    expect(out.qualification_questions).toHaveLength(5);
  });
  it("mensagem ao cliente continua estrita (não é cortada)", () => {
    expect(sdrOutputSchema.safeParse({ diagnosis: "d", service: "S1", subject: "", message: "m".repeat(1501), qualification_questions: ["a"], next_action: "n" }).success).toBe(false);
  });
  it("schema vira ferramenta", () => expect(toToolSchema(sdrOutputSchema)).toMatchObject({ type: "object", required: expect.arrayContaining(["message", "qualification_questions"]) }));
});

describe("verificação da mensagem", () => {
  it("limpa", () => expect(checkMessage("Oi, tudo bem? Vi que vocês atendem pelo WhatsApp. Posso te contar uma ideia?", "whatsapp")).toEqual([]));
  it.each([
    ["veja em https://x.com", "link"], ["acesse vexaflows.com.br", "link"], ["por apenas R$ 500", "preço"], ["aumente 30% as vendas", "preço"],
    ["resultado garantido", "preço"], ["Olá [nome]", "marcador"],
  ])("%s → aviso de %s", (t, kind) => expect(checkMessage(t, "whatsapp").join(" ")).toMatch(kind === "link" ? /link/ : kind === "preço" ? /preço/ : /marcador/));
  it("longa só avisa no WhatsApp", () => {
    expect(checkMessage("a".repeat(450), "whatsapp")).toHaveLength(1);
    expect(checkMessage("a".repeat(450), "email")).toHaveLength(0);
  });
});

describe("aviso de canal", () => {
  it("fixo no WhatsApp avisa; celular não; outros canais não", () => {
    expect(channelWarning("whatsapp", "556132445566")).toMatch(/fixo/);
    expect(channelWarning("whatsapp", null)).toMatch(/sem telefone/);
    expect(channelWarning("whatsapp", "5561999990000")).toBeNull();
    expect(channelWarning("phone", "556132445566")).toBeNull();
  });
});

describe("utilitários", () => {
  it("código de serviço", () => {
    expect(serviceIdFromCode("S2", [{ id: "a" }, { id: "b" }])).toBe("b");
    expect(serviceIdFromCode("S9", [{ id: "a" }])).toBeNull();
    expect(serviceIdFromCode("none", [{ id: "a" }])).toBeNull();
  });
  it("links prontos", () => {
    expect(whatsappLink("5561999990000", "Olá, tudo bem?")).toBe("https://wa.me/5561999990000?text=Ol%C3%A1%2C%20tudo%20bem%3F");
    expect(mailtoLink("a@b.com", "Oi", "Linha 1\nLinha 2")).toBe("mailto:a%40b.com?subject=Oi&body=Linha%201%0ALinha%202");
  });
  it("edição", () => {
    expect(editOutreachSchema.safeParse({ subject: "", content: "   " }).success).toBe(false);
    expect(editOutreachSchema.parse({ subject: " a ", content: " b " })).toEqual({ subject: "a", content: "b" });
  });
});
