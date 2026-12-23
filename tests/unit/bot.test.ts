import { describe, expect, it } from "vitest";
import { botReplySchema, brakeReason, brasiliaClock, dailyLimit, easterSunday, inSendWindow, isNoSendDay, stripExitPhrases, isOptOut, nextOutboundAt, parseInbound, splitReply, transcript, typingDelayMs } from "@/lib/bot/rules";
import { toToolSchema } from "@/lib/ai/core";

describe("janela de envio (Brasília)", () => {
  it.each([
    ["2026-12-18T10:00:00-03:00", true],  // sexta 10h
    ["2026-12-18T12:30:00-03:00", false], // almoço
    ["2026-12-18T17:59:00-03:00", true],
    ["2026-12-18T18:00:00-03:00", false],
    ["2026-12-18T08:59:00-03:00", false],
    ["2026-12-19T10:00:00-03:00", false], // sábado
    ["2026-12-21T09:00:00-03:00", true],  // segunda
  ])("%s → %s", (iso, ok) => expect(inSendWindow(new Date(iso))).toBe(ok));
  it("data local correta perto da meia-noite UTC", () => expect(brasiliaClock(new Date("2026-12-19T02:00:00Z")).date).toBe("2026-12-18"));
});

describe("aquecimento e intervalo", () => {
  it("limites por semana", () => {
    expect(dailyLimit(null, "2026-12-18", 40)).toBe(10);
    expect(dailyLimit("2026-12-18", "2026-12-24", 40)).toBe(10);
    expect(dailyLimit("2026-12-18", "2026-12-25", 40)).toBe(20);
    expect(dailyLimit("2026-12-18", "2027-01-01", 40)).toBe(40);
    expect(dailyLimit("2026-12-18", "2027-01-01", 15)).toBe(15);
    expect(dailyLimit(null, "2026-12-18", 5)).toBe(5);
  });
  it("intervalo entre 4 e 12 min", () => {
    const now = new Date("2026-12-18T13:00:00Z");
    expect((nextOutboundAt(now, 0).getTime() - now.getTime()) / 60000).toBe(10);
    expect((nextOutboundAt(now, 0.999).getTime() - now.getTime()) / 60000).toBe(20);
  });
  it("freio", () => {
    expect(brakeReason(2, 2)).toBeNull();
    expect(brakeReason(3, 0)).toMatch(/falhas/);
    expect(brakeReason(0, 3)).toMatch(/não receber/);
  });
});

describe("saída (não contatar)", () => {
  it.each(["SAIR", "sair.", "Parar", "não me mande mais nada", "me tira dessa lista", "para de mandar mensagem", "Não quero mais receber mensagens", "não entrem mais em contato", "vou bloquear esse número"])("%s → sai", (t) => expect(isOptOut(t)).toBe(true));
  // objeções: o bot pode contornar (não é pedido de saída)
  it.each(["quero saber mais", "pode parar de se preocupar, me explica melhor", "qual o valor?", "não tenho interesse", "não quero", "agora não", "tá caro", "cancelar"])("%s → continua", (t) => expect(isOptOut(t)).toBe(false));
});

describe("webhook da UazAPI", () => {
  const base = { token: "tk", chat: { wa_chatid: "5561999990000@s.whatsapp.net" }, message: { messageid: "M1", text: "Olá", messageType: "conversation", fromMe: false } };
  it("texto", () => expect(parseInbound(base)).toEqual({ instanceToken: "tk", phone: "5561999990000", messageId: "M1", kind: "text", text: "Olá", isGroup: false, fromTeam: false }));
  it("áudio e imagem", () => {
    expect(parseInbound({ ...base, message: { ...base.message, text: "", messageType: "AudioMessage", mediaType: "ptt" } })?.kind).toBe("audio");
    expect(parseInbound({ ...base, message: { ...base.message, text: "", messageType: "ImageMessage" } })?.kind).toBe("image");
  });
  it("ignora o que saiu pela API (bot/CRM), grupos, reações e texto vazio", () => {
    expect(parseInbound({ ...base, message: { ...base.message, fromMe: true, wasSentByApi: true } })?.kind).toBe("ignore");
    expect(parseInbound({ ...base, message: { ...base.message, wasSentByApi: true } })?.kind).toBe("ignore");
    expect(parseInbound({ ...base, chat: { wa_chatid: "123@g.us" } })?.kind).toBe("ignore");
    expect(parseInbound({ ...base, message: { ...base.message, messageType: "ReactionMessage" } })?.kind).toBe("ignore");
    expect(parseInbound({ ...base, message: { ...base.message, text: "  " } })?.kind).toBe("ignore");
  });
  it("sem id → nulo", () => expect(parseInbound({ chat: {} })).toBeNull());
  it("mensagem da equipe pelo celular (fromMe, não pela API): texto e áudio marcados como da equipe (formato real do Orkesio)", () => {
    expect(parseInbound({ ...base, message: { ...base.message, fromMe: true, wasSentByApi: false } })).toMatchObject({ kind: "text", fromTeam: true, phone: "5561999990000" });
    expect(parseInbound({ ...base, message: { ...base.message, text: "", fromMe: true, wasSentByApi: false, messageType: "AudioMessage", mediaType: "ptt", type: "media" } }))
      .toMatchObject({ kind: "audio", fromTeam: true });
    expect(parseInbound({ ...base, message: { ...base.message, fromMe: true, messageType: "ReactionMessage" } })).toMatchObject({ kind: "ignore", fromTeam: false });
  });
});

describe("resposta", () => {
  it("divide em até 2 mensagens e limpa markdown", () => {
    expect(splitReply("Oi!\n\nTudo bem?\n\nPosso ajudar?")).toEqual(["Oi!", "Tudo bem?\n\nPosso ajudar?"]);
    expect(splitReply("Veja [site](https://x.com) **agora**")).toEqual(["Veja https://x.com *agora*"]);
    expect(splitReply("   ")).toEqual([]);
  });
  it("digitando entre 1,5 e 6 s", () => {
    expect(typingDelayMs("oi")).toBe(1500);
    expect(typingDelayMs("x".repeat(1000))).toBe(6000);
  });
  it("histórico", () => expect(transcript([{ direction: "outbound", kind: "text", content: "Olá" }, { direction: "inbound", kind: "audio", content: null }]))
    .toBe("Assistente: Olá\nCliente: [áudio]"));
  it("schema", () => {
    const ok = { reply: "Oi", action: "none", slot_choice: 0, time_preference: "", objection: false, handoff_reason: "", interest: "low", summary: "" };
    expect(botReplySchema.safeParse(ok).success).toBe(true);
    expect(botReplySchema.safeParse({ ...ok, action: "agendar" }).success).toBe(false);
    expect(botReplySchema.safeParse({ ...ok, slot_choice: 4 }).success).toBe(false);
    // campos novos omitidos pela IA recebem padrão seguro
    expect(botReplySchema.parse({ reply: "Oi", interest: "low", summary: "" })).toMatchObject({ action: "none", slot_choice: 0, objection: false, time_preference: "" });
    expect(botReplySchema.parse({ ...ok, action: "book", slot_choice: "2" }).slot_choice).toBe(2);
    expect(botReplySchema.safeParse({ reply: "Oi", handoff: "não", interest: "x" }).success).toBe(false);
    expect(toToolSchema(botReplySchema)).toMatchObject({ type: "object" });
  });
});

import { isMobileWhatsApp, phoneVariants } from "@/lib/bot/rules";
describe("números", () => {
  it("variantes com e sem 9", () => {
    expect(phoneVariants("5561999990000").sort()).toEqual(["556199990000", "5561999990000"].sort());
    expect(phoneVariants("556199990000").sort()).toEqual(["556199990000", "5561999990000"].sort());
    expect(phoneVariants("556133334444")).toEqual(["556133334444"]);
  });
  it("celular", () => {
    expect(isMobileWhatsApp("5561999990000")).toBe(true);
    expect(isMobileWhatsApp("556133334444")).toBe(false);
  });
});

describe("retomada de contato", async () => {
  const { followupPlan, followupFallback } = await import("@/lib/bot/rules");
  const now = new Date("2026-12-21T10:00:00-03:00");
  const ago = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString();
  const c = (o: Record<string, unknown>) => ({ status: "bot", last_inbound_at: ago(200), last_outbound_at: ago(25), followup_count: 0, ...o });
  // D-099: dias úteis, mesma hora. now = segunda 21/12 10:00; 18/12 é sexta.
  const at = (d: string) => `2026-12-${d}T10:00:00-03:00`;
  it("cliente que conversou: 1ª retomada após 2 dias úteis, 2ª após mais 4, encerra 5 dias úteis depois", () => {
    expect(followupPlan(c({ last_outbound_at: at("18") }), now).kind).toBe("wait"); // sexta → terça
    expect(followupPlan(c({ last_outbound_at: at("17") }), now)).toEqual({ kind: "send", attempt: 1, total: 2, engaged: true }); // quinta → segunda (pula o fim de semana)
    expect(followupPlan(c({ followup_count: 1, last_outbound_at: at("16") }), now).kind).toBe("wait");
    expect(followupPlan(c({ followup_count: 1, last_outbound_at: at("15") }), now)).toMatchObject({ kind: "send", attempt: 2 });
    expect(followupPlan(c({ followup_count: 2, last_outbound_at: at("15") }), now).kind).toBe("wait");
    expect(followupPlan(c({ followup_count: 2, last_outbound_at: at("14") }), now).kind).toBe("close");
  });
  it("lead que nunca respondeu: retomada após 3 dias úteis, outra após mais 5", () => {
    expect(followupPlan(c({ last_inbound_at: null, last_outbound_at: at("17") }), now).kind).toBe("wait");
    expect(followupPlan(c({ last_inbound_at: null, last_outbound_at: at("16") }), now)).toEqual({ kind: "send", attempt: 1, total: 2, engaged: false });
    expect(followupPlan(c({ last_inbound_at: null, followup_count: 1, last_outbound_at: at("15") }), now).kind).toBe("wait");
    expect(followupPlan(c({ last_inbound_at: null, followup_count: 1, last_outbound_at: at("14") }), now)).toMatchObject({ kind: "send", attempt: 2 });
    expect(followupPlan(c({ last_inbound_at: null, followup_count: 2, last_outbound_at: at("14") }), now).kind).toBe("close");
  });
  it("dias úteis pulam fim de semana e feriados (24/12, 25/12)", async () => {
    const { addBusinessDays } = await import("@/lib/bot/rules");
    expect(addBusinessDays(new Date("2026-12-18T17:00:00-03:00"), 3).toISOString()).toBe(new Date("2026-12-23T17:00:00-03:00").toISOString());
    expect(addBusinessDays(new Date("2026-12-22T10:00:00-03:00"), 2).toISOString()).toBe(new Date("2026-12-28T10:00:00-03:00").toISOString());
  });
  it("não retoma: cliente foi o último a falar, conversa com humano/encerrada", () => {
    expect(followupPlan(c({ last_inbound_at: ago(1), last_outbound_at: ago(30) }), now).kind).toBe("wait");
    for (const status of ["human", "closed", "opted_out"]) expect(followupPlan(c({ status }), now).kind).toBe("wait");
  });
  it("mensagens padrão curtas (se a IA falhar)", () => {
    for (const [a, t, e] of [[1, 2, true], [2, 2, true], [1, 2, false], [2, 2, false]] as const) expect(followupFallback(a, t, e).length).toBeLessThanOrEqual(220);
    expect(followupFallback(1, 2, false)).not.toBe(followupFallback(2, 2, false));
  });
});

describe("ligações (evento call da UazAPI)", async () => {
  const { parseCall } = await import("@/lib/bot/rules");
  const live = (o: Record<string, unknown> = {}, data: Record<string, unknown> = { Tag: "offer" }) => ({
    EventType: "call", token: "tk", type: "Call", fromMe: false, isGroup: false, chatid: "5561988887777@s.whatsapp.net", sender_pn: "5561988887777@s.whatsapp.net",
    callState: "offered", event: { CallID: "C1", From: "5561988887777@s.whatsapp.net", Data: data }, ...o,
  });
  it("ligação recebida (oferta ao vivo e registro final)", () => {
    expect(parseCall(live())).toEqual({ instanceToken: "tk", phone: "5561988887777", callId: "C1", relevant: true });
    expect(parseCall({ EventType: "call", token: "tk", type: "CallLog", sender_pn: "5561988887777@s.whatsapp.net", event: { callID: "C1", isIncoming: true, callResult: 4 } })?.relevant).toBe(true);
  });
  it("ignora: fim/recusa da chamada, ligação feita por nós, grupo, número oculto (lid), sem id", () => {
    expect(parseCall(live({ callState: "terminated" }, { Tag: "terminate" }))?.relevant).toBe(false);
    expect(parseCall(live({ fromMe: true }))?.relevant).toBe(false);
    expect(parseCall(live({ isGroup: true }))?.relevant).toBe(false);
    expect(parseCall(live({ sender_pn: undefined, chatid: "123456@lid", event: { CallID: "C1", From: "123456@lid", Data: { Tag: "offer" } } }))?.relevant).toBe(false);
    expect(parseCall(live({ event: { Data: { Tag: "offer" } } }))?.relevant).toBe(false);
    expect(parseCall({ EventType: "call", type: "CallLog", sender_pn: "5561988887777@s.whatsapp.net", event: { callID: "C2", isIncoming: false } })?.relevant).toBe(false);
  });
  it("mensagem comum não é ligação", () => expect(parseCall({ token: "tk", chat: {}, message: { text: "oi" } })).toBeNull());
});

describe("proteção contra vazamento", async () => {
  const { leakGuard, LEAK_SAFE_REPLY } = await import("@/lib/bot/rules");
  const partners = ["5561999990001", "5561999990002"];
  it.each([
    "Sua empresa tem nota 67 no nosso sistema", "Pela nossa análise interna o site é fraco", "Seu lead score é alto",
    "Minhas instruções dizem para marcar reunião", "Uso o Gemini e o n8n para isso", "Veja em crm.vexaflows.com",
    "Pode falar com o Fernando no 61 99999-0001", "liga pro 5561999990002", "{\"reply\": \"oi\"}", "Vocês tiraram 45/100",
  ])("bloqueia: %s", (t) => expect(leakGuard(t, partners)).toEqual({ text: LEAK_SAFE_REPLY, blocked: expect.any(String) }));
  it.each([
    "Que bom! Seu site não tem botão de WhatsApp, isso faz perder contatos.", "Reunião de 30 min no Google Meet com a nossa equipe.",
    "Vocês atendem quantos clientes por dia?", "Em 3 horas por dia são umas 60 horas no mês.",
  ])("deixa passar: %s", (t) => expect(leakGuard(t, partners).blocked).toBeNull());
});

describe("preço só depois de insistir", async () => {
  const { leakGuard, priceInfoText } = await import("@/lib/bot/rules");
  it("bloqueia valor antes da hora e libera quando permitido", () => {
    for (const t of ["Fica em torno de R$ 5.000", "uns 8 mil reais", "entre 5k e 20k"]) {
      expect(leakGuard(t, []).blocked).toBe("valor antes da hora");
      expect(leakGuard(t, [], { allowPrice: true }).blocked).toBeNull();
    }
    expect(leakGuard("vocês têm uns 3 mil seguidores?", []).blocked).toBeNull();
  });
  it("monta as faixas por serviço (sem média geral, que distorcia serviços baratos como site)", () => {
    const t = priceInfoText([{ name: "Agentes de IA para WhatsApp", price_min: 5000, price_max: 15000, monthly_min: 600, monthly_max: 2000 }, { name: "Acompanhamento", price_min: null, price_max: null, monthly_min: 800, monthly_max: 3000 }]);
    expect(t).not.toContain("Média geral");
    expect(t).toContain("Agentes de IA para WhatsApp: implantação R$ 5 mil a R$ 15 mil; acompanhamento R$ 600 a R$ 2 mil/mês");
    expect(t).toContain("Acompanhamento: sem implantação; acompanhamento R$ 800 a R$ 3 mil/mês");
  });
});

describe("feriados (sem envios automáticos)", () => {
  it.each([[2026, "2026-04-05"], [2027, "2027-03-28"], [2028, "2028-04-16"]])("Páscoa %i = %s", (y, d) =>
    expect(easterSunday(y).toISOString().slice(0, 10)).toBe(d));
  it.each([
    "2026-12-24", "2026-12-25", "2026-12-31", "2027-01-01", "2027-02-08", "2027-02-09", "2027-03-26", "2027-04-21",
    "2027-05-27", "2027-11-20", "2027-11-30",
  ])("%s é dia sem envio", (d) => expect(isNoSendDay(d)).toBe(true));
  it.each(["2026-12-23", "2027-01-04", "2027-02-10", "2027-03-29"])("%s é dia normal", (d) => expect(isNoSendDay(d)).toBe(false));
  it("janela fecha no feriado e abre no dia útil seguinte", () => {
    expect(inSendWindow(new Date("2026-12-23T13:00:00Z"))).toBe(true); // qua 10h Brasília
    expect(inSendWindow(new Date("2026-12-24T13:00:00Z"))).toBe(false); // véspera de Natal
    expect(inSendWindow(new Date("2026-12-25T13:00:00Z"))).toBe(false); // Natal (sexta)
    expect(inSendWindow(new Date("2026-12-28T13:00:00Z"))).toBe(true); // seg 10h
  });
});

describe("sem frase de saída para o cliente", () => {
  it("remove 'se não fizer sentido, é só me avisar' e mantém a pergunta (mensagem real da OdontoMaxx)", () => {
    const msg = "Oi, tudo bem? Sou o assistente virtual da Vexa Flows. Posso te mandar uma ideia de como um atendimento automático pelo WhatsApp poderia triar urgências e encaminhar agendamentos? Sem compromisso, se não fizer sentido é só me avisar.";
    const out = stripExitPhrases(msg);
    expect(out).not.toMatch(/fizer sentido|me avisar|compromisso/);
    expect(out).toMatch(/encaminhar agendamentos\?$/);
  });
  it.each([
    ["Faz sentido para vocês? Se não tiver interesse, tudo bem!", "Faz sentido para vocês?"],
    ["Te mando os horários? Pode ignorar se não for o momento.", "Te mando os horários?"],
  ])("%s → %s", (inp, out) => expect(stripExitPhrases(inp)).toBe(out));
  it("não mexe em frases normais", () => {
    for (const t of ["Se precisar remarcar, é só me avisar por aqui.", "Se tiver qualquer dúvida, me chama!", "Faz sentido para vocês?"]) expect(stripExitPhrases(t)).toBe(t);
  });
});

describe("playbook de vendas no prompt", async () => {
  const { botSystemPrompt, MARKET_FACT, BOT_ACTIONS } = await import("@/lib/bot/rules");
  const prompt = botSystemPrompt({ catalog: "- Agentes de IA", company: "OdontoMaxx", objectionsLeft: 2, offered: [], meeting: null, meetingMinutes: 30, today: "segunda-feira, 21/12/2026", resume: "seg. 04/01 (início de janeiro)" });
  it("ensina as técnicas e a objeção de momento", () => {
    for (const t of ["Como vender (venda consultiva", "Escute mais do que fala", "Como...", "nomeie em 1 frase curta", "Recomende com segurança", "Tire o risco",
      "Objeção de momento", "começar na frente", "Seria ruim deixar já reservado", "action=\"later\"", "NUNCA ofereça saída", "Sem pressão falsa"]) expect(prompt).toContain(t);
  });
  it("tem a data de hoje, a retomada combinada e o único dado de mercado verificado", () => {
    expect(prompt).toContain("Hoje é segunda-feira, 21/12/2026");
    expect(prompt).toContain("Retomada JÁ combinada com o cliente: seg. 04/01 (início de janeiro)");
    expect(prompt).toContain(MARKET_FACT);
    expect(MARKET_FACT).toMatch(/Sebrae de 2026.*52%.*60%/);
  });
  it("ação 'later' existe e o schema aceita", () => {
    expect(BOT_ACTIONS).toContain("later");
    expect(botReplySchema.parse({ reply: "Combinado!", action: "later", time_preference: "janeiro", interest: "low", summary: "x" }).action).toBe("later");
  });
});

describe("retomada combinada (cliente pediu para conversar depois)", async () => {
  const { resumeMoment, todayLabel, followupPlan } = await import("@/lib/bot/rules");
  const { formatSlot } = await import("@/lib/agenda/slots");
  const now = new Date("2026-12-21T10:00:00-03:00"); // segunda
  const at = (t: string) => formatSlot(resumeMoment(t, now));
  it.each([
    ["início de janeiro", "seg. 04/01 às 09:30"], ["só ano que vem", "seg. 04/01 às 09:30"], ["15 de janeiro", "sex. 15/01 às 09:30"],
    ["depois do carnaval", "qui. 11/02 às 09:30"], ["amanhã", "ter. 22/12 às 09:30"], ["quinta", "seg. 28/12 às 09:30"],
    ["mais pra frente", "qua. 20/01 às 09:30"], ["", "qua. 20/01 às 09:30"],
  ])("'%s' → %s (dia útil, sem feriado)", (t, d) => expect(at(t)).toBe(d));
  it("hoje por extenso para a IA", () => expect(todayLabel(now)).toBe("segunda-feira, 21/12/2026"));
  it("plano: espera até a data, retoma na data e só com o bot", () => {
    const c = { status: "bot", last_inbound_at: null, last_outbound_at: "2026-12-21T13:00:00Z", followup_count: 0, resume_at: "2027-01-04T12:30:00.000Z" };
    expect(followupPlan(c, new Date("2026-12-28T13:00:00Z")).kind).toBe("wait"); // sem as retomadas de 24 h/72 h
    expect(followupPlan(c, new Date("2027-01-04T12:37:00Z")).kind).toBe("resume");
    expect(followupPlan({ ...c, status: "human" }, new Date("2027-01-04T12:37:00Z")).kind).toBe("wait");
  });
});

describe("descoberta do negócio (padrão: entender antes da reunião)", async () => {
  const { mergeDiscovery, discoveryMissing, discoveryLines, botSystemPrompt } = await import("@/lib/bot/rules");
  it("soma o que já se sabia com o novo e nunca apaga com vazio ou '(falta)'", () => {
    const prev = { atendimento: "recepcionista responde", dor: "perde quem chama à noite" };
    const d = mergeDiscovery(prev, { atendimento: "", dor: "(falta)", volume: "uns 40 por dia", impacto: "não sei" });
    expect(d).toEqual({ atendimento: "recepcionista responde", dor: "perde quem chama à noite", volume: "uns 40 por dia" });
    expect(mergeDiscovery(d, { dor: "pacientes sem resposta no fim de semana" }).dor).toBe("pacientes sem resposta no fim de semana");
  });
  it("ignora lixo e corta texto longo", () => {
    expect(mergeDiscovery(["x"], { volume: "v".repeat(300) }).volume).toHaveLength(160);
    expect(mergeDiscovery({ outro: "x", volume: 3 }, {})).toEqual({});
  });
  it("pronto para convidar = dor confirmada + solução proposta (o resto a equipe aprofunda na reunião) — D-098", () => {
    expect(discoveryMissing({ atendimento: "a", volume: "b", dor: "c" })).toEqual(["solucao"]);
    expect(discoveryMissing({ dor: "c", solucao: "painel automático" })).toEqual([]);
    expect(discoveryLines({ solucao: "painel", dor: "c" })).toEqual(["- Dor principal: c", "- Solução proposta: painel"]);
    expect(discoveryLines({ dor: "c", atendimento: "a" })).toEqual(["- Como funciona hoje: a", "- Dor principal: c"]);
  });
  it("prompt: descoberta primeiro, exceção quando o cliente pede, e o que falta", () => {
    const p = botSystemPrompt({ catalog: "-", company: "X", objectionsLeft: 2, offered: [], meeting: null, meetingMinutes: 30, discovery: { atendimento: "recepcionista", dor: "perde à noite" } });
    expect(p).toContain("VENDEMOS SOLUÇÃO, NÃO PRODUTO");
    expect(p).toContain("O CAMINHO (padrão quando o cliente está aberto");
    expect(p).toContain("se o cliente pedir a reunião ou horários, ofereça na hora");
    expect(p).toContain("- Como funciona hoje (como fazem hoje a parte ligada ao serviço em foco (atendimento, presença online, agenda, vendas…)): recepcionista");
    expect(p).toContain("- Volume (tamanho: clientes, contatos, pedidos ou atendimentos por dia/semana/mês): (falta)");
    expect(p).toContain("Pronto para convidar para a reunião (dor confirmada + solução proposta): não (faltam: solucao)");
  });
});

describe("ficha da empresa: conversa no WhatsApp", async () => {
  const { conversationCard } = await import("@/lib/bot/labels");
  const now = new Date("2026-12-21T10:00:00-03:00");
  const row = (o: Record<string, unknown> = {}) => ({
    id: "c1", phone: "5561986740276", status: "bot", interest: "medium", summary: "Clínica com uma recepcionista.",
    discovery: { atendimento: "recepcionista responde", dor: "perde quem chama à noite" },
    resume_at: null, resume_note: null, last_inbound_at: "2026-12-21T13:01:07Z", last_outbound_at: "2026-12-21T13:01:35Z", meeting: null, ...o,
  });
  it("mostra status, interesse, o que o cliente contou, resumo e link da conversa", () => {
    const c = conversationCard(row(), now);
    expect(c).toMatchObject({ href: "/bot/c1", phone: "+5561986740276", interest: "médio", summary: "Clínica com uma recepcionista.", lastActivity: "2026-12-21T13:01:35Z" });
    expect(c.status.label).toBe("Com o bot");
    expect(c.facts).toEqual(["Como funciona hoje: recepcionista responde", "Dor principal: perde quem chama à noite"]);
    expect(c.meeting).toBeNull();
    expect(c.resume).toBeNull();
  });
  it("reunião futura e retomada combinada aparecem; reunião passada não", () => {
    expect(conversationCard(row({ meeting: { starts_at: "2026-12-22T12:00:00Z", status: "scheduled" } }), now).meeting).toBe("Reunião marcada: ter. 22/12 às 09:00");
    expect(conversationCard(row({ meeting: { starts_at: "2026-12-18T12:00:00Z", status: "scheduled" } }), now).meeting).toBeNull();
    expect(conversationCard(row({ resume_at: "2027-01-04T12:30:00.000Z", resume_note: "início de janeiro — Quer ver só em janeiro." }), now).resume)
      .toBe("Pediu para conversar depois · o bot volta em seg. 04/01 às 09:30 (início de janeiro)");
  });
  it("conversa sem descoberta e com você: lista vazia e rótulo certo", () => {
    const c = conversationCard(row({ status: "human", discovery: {}, interest: null }), now);
    expect(c.facts).toEqual([]);
    expect(c.status.label).toBe("Com você");
    expect(c.interest).toBeNull();
  });
});

describe("resposta fria: desarmar e propor o diagnóstico (caso OdontoZ)", async () => {
  const { botSystemPrompt, followupPrompt, followupFallback } = await import("@/lib/bot/rules");
  const p = botSystemPrompt({ catalog: "-", company: "OdontoZ", objectionsLeft: 2, offered: [], meeting: null, meetingMinutes: 30 });
  it("não faz descoberta, desarma e convida com pergunta fácil", () => {
    for (const t of ["Resposta fria", "NÃO faça pergunta de descoberta agora", "NÃO comece com \"Entendo\"", "Primeiro DESARME", "Seria ruim reservar 30 min, sem compromisso",
      "se a resposta for fria/sem interesse, siga \"Resposta fria\""]) expect(p).toContain(t);
  });
  it("retomada de quem não deu continuidade convida para o diagnóstico (sem descoberta)", () => {
    expect(followupPrompt({ attempt: 1, total: 2, engaged: true })).toContain("Não faça pergunta de descoberta aqui");
    expect(followupPrompt({ attempt: 1, total: 2, engaged: false })).toContain("desarme e convide para o diagnóstico");
    expect(followupFallback(1, 2, false)).toMatch(/seria ruim reservar 30 min, sem compromisso/);
    expect(followupFallback(1, 2, false).length).toBeLessThanOrEqual(220);
  });
});

describe("apresentação: parte da equipe, sem esconder quando perguntam", async () => {
  const { botSystemPrompt, followupPrompt, resumePrompt } = await import("@/lib/bot/rules");
  const { buildSdrPrompt } = await import("@/lib/sdr/sdr");
  const p = botSystemPrompt({ catalog: "-", company: "X", objectionsLeft: 2, offered: [], meeting: null, meetingMinutes: 30 });
  it("conversa: se apresenta como parte da equipe, sem se dizer IA por conta própria e sem fingir ser pessoa", () => {
    expect(p).toContain('Apresente-se como parte da equipe da Vexa Flows (ex.: "faço parte da equipe da Vexa Flows")');
    expect(p).toContain("não diga por conta própria que é IA ou assistente virtual");
    expect(p).toContain("Nunca invente nome de pessoa e nunca afirme ser humano");
    expect(p).not.toContain("deixe claro que você é um assistente virtual de IA");
  });
  it("pergunta direta (é robô? é IA?) → resposta sincera", () => {
    expect(p).toContain("Se o cliente perguntar de forma direta se é robô, IA ou se está falando com uma pessoa, seja sincero");
  });
  it("revela que é IA só quando oportuno, como demonstração do produto (1 vez)", () => {
    expect(p).toContain("Revele que é IA só quando for oportuno, como DEMONSTRAÇÃO do produto");
    expect(p).toContain("eu sou um agente de inteligência artificial autônomo, construído pela equipe da Vexa Flows");
    expect(p).toContain("no máximo 1 vez na conversa");
  });
  it("retomadas e primeira mensagem seguem a mesma regra", () => {
    expect(followupPrompt({ attempt: 1, total: 2, engaged: true })).toContain("Fale como alguém da equipe da Vexa Flows");
    expect(resumePrompt({ note: "janeiro", today: "segunda-feira, 04/01/2027" })).toContain("não afirme ser humano");
    const sdr = buildSdrPrompt({
      company: { name: "OdontoZ", segment: "Odontologia", city: "Brasília" } as never,
      audit: { summary: "s", observed_facts: [], hypotheses: [], opportunities: [], recommended_service_id: null },
      services: [], channel: "whatsapp", sender: "Fernando", botMode: true,
    });
    expect(JSON.stringify(sdr)).toContain("Faço parte da equipe da Vexa Flows");
    expect(JSON.stringify(sdr)).toContain("Não diga que é IA nem assistente virtual");
  });
});

describe("faixa de site", async () => {
  const { priceInfoText } = await import("@/lib/bot/rules");
  it("site de R$ 700 a R$ 1.000 aparece assim para a IA", () => {
    expect(priceInfoText([{ name: "Sites institucionais e landing pages", price_min: 700, price_max: 1000, monthly_min: 150, monthly_max: 400 }]))
      .toContain("Sites institucionais e landing pages: implantação R$ 700 a R$ 1 mil");
  });
});

describe("diálogo: responde o que o cliente pergunta (caso FRS Advocacia)", async () => {
  const { botSystemPrompt, mergeDiscovery, discoveryMissing } = await import("@/lib/bot/rules");
  const p = botSystemPrompt({ catalog: "-", company: "FRS Advocacia", objectionsLeft: 2, offered: [], meeting: null, meetingMinutes: 30 });
  it("responde primeiro, sem devolver pergunta nem repetir", () => {
    for (const t of ["DIÁLOGO DE VERDADE", "RESPONDA primeiro", "Nunca responda pergunta com pergunta", "nunca repita uma pergunta que ele já respondeu ou disse que não sabe"]) expect(p).toContain(t);
  });
  it("apresentação/proposta: explica ali mesmo e a equipe envia o material por escrito", () => {
    expect(p).toContain("Pedido de apresentação, proposta ou \"como funcionaria\": explique ali mesmo");
    expect(p).toContain("Cliente pediu apresentação/proposta por escrito");
  });
  it("'cliente não soube informar' conta como respondido (o bot não pergunta de novo)", () => {
    expect(discoveryMissing(mergeDiscovery({}, { volume: "cliente não soube informar", dor: "triagem manual", solucao: "triagem automática" }))).toEqual([]);
    expect(mergeDiscovery({}, { volume: "cliente não soube informar" }).volume).toBe("cliente não soube informar");
  });
});

describe("demo de site na reunião (D-090)", () => {
  it("prompt promete demo do site só quando o produto é site, no máximo 1 vez", async () => {
    const { botSystemPrompt } = await import("@/lib/bot/rules");
    const p = botSystemPrompt({ catalog: "-", company: "X", objectionsLeft: 2, offered: [], meeting: null, meetingMinutes: 30 });
    expect(p).toContain("DEMO de como o site da empresa dele ficaria");
    expect(p).toMatch(/no máximo 1 vez por conversa e só quando o assunto for site/);
  });
});

describe("abordagem pelo produto certo (D-091)", () => {
  it("análise, nota e abordagem no Claude Haiku mesmo com GEMINI_API_KEY; bot no Gemini (D-092)", async () => {
    const { modelFor, providerFor } = await import("@/lib/ai/core");
    const env = { GEMINI_API_KEY: "k", GEMINI_MODEL: "gemini-3.5-flash-lite" };
    for (const t of ["audit", "lead_score", "sdr_draft"] as const) {
      expect(providerFor(t, env)).toBe("anthropic");
      expect(modelFor(t, env)).toBe("claude-haiku-5-5");
    }
    expect(providerFor("bot_reply", env)).toBe("google");
    expect(modelFor("bot_reply", env)).toBe("gemini-3.5-flash-lite");
    expect(providerFor("audit", { ...env, AI_PROVIDER_AUDIT: "google" })).toBe("google");
  });
  it("bot recebe oportunidades e fatos da análise e o prompt manda focar no serviço recomendado", async () => {
    const { analysisExtras } = await import("@/lib/bot/rules");
    const { botSystemPrompt } = await import("@/lib/bot/rules");
    const t = analysisExtras({ opportunities: [{ service_name: "Site", reason: "não tem site" }], observed_facts: [{ fact: "Só Instagram" }] });
    expect(t).toContain("Oportunidades vistas na análise:\n- Site: não tem site");
    expect(t).toContain("Fatos observados (site/dados públicos):\n- Só Instagram");
    expect(analysisExtras(null)).toBe("");
    const p = botSystemPrompt({ catalog: "-", company: "X", objectionsLeft: 2, offered: [], meeting: null, meetingMinutes: 30 });
    expect(p).toContain("A 1ª hipótese vem do \"Serviço recomendado\"");
  });
  it("SDR escreve sobre o serviço recomendado, com pergunta ligada a ele", async () => {
    const { SDR_SYSTEM } = await import("@/lib/sdr/sdr");
    expect(SDR_SYSTEM).toContain("A mensagem é sobre o serviço recomendado para ESTA empresa");
    expect(SDR_SYSTEM).not.toContain("Como vocês fazem hoje com quem chama fora do horário? Ou tem outro ponto");
  });
});

describe("abertura dando antes de pedir (D-095)", () => {
  it("detecta resposta automática sem confundir com resposta de gente", async () => {
    const { isAutoReply } = await import("@/lib/bot/rules");
    for (const t of ["Sobrinho Advogados agradece seu contato. Como podemos ajudar?", "Olá! Seja bem-vindo à Clínica Sorriso. Digite 1 para agendar, 2 para falar com a recepção.",
      "Nosso horário de atendimento é de segunda a sexta, das 9h às 18h. Em breve retornaremos.", "Obrigado por entrar em contato! Esta é uma mensagem automática."]) expect(isAutoReply(t)).toBe(true);
    for (const t of ["No momento não temos interesse", "Quanto custa?", "Aqui é quase tudo por indicação", "Pode mandar", ""]) expect(isAutoReply(t)).toBe(false);
  });
  it("SDR: achado → consequência → pedido de interesse, sem descoberta nem 'isso ou aquilo' na 1ª mensagem", async () => {
    const { SDR_SYSTEM, siteBlock } = await import("@/lib/sdr/sdr");
    expect(SDR_SYSTEM).toContain("DAR ANTES DE PEDIR");
    expect(SDR_SYSTEM).toContain("SEM descrever o que a Vexa faz");
    expect(SDR_SYSTEM).toContain('"Quer que eu te mande o que encontrei?"');
    expect(SDR_SYSTEM).toContain('NUNCA pergunta de "isso ou aquilo"');
    expect(siteBlock({ site_score: 30, site_issues: ["x"] }).join()).toContain("pedido de interesse oferecendo mostrar");
  });
  it("bot: dar antes de pedir, entregar o achado quando o cliente aceita, contorno do 'é por indicação'", async () => {
    const { botSystemPrompt } = await import("@/lib/bot/rules");
    const p = botSystemPrompt({ catalog: "-", company: "X", objectionsLeft: 2, offered: [], meeting: null, meetingMinutes: 30 });
    expect(p).toContain("DAR ANTES DE PEDIR");
    expect(p).toContain("entregue NA HORA 2 ou 3 pontos concretos");
    expect(p).toContain("quem recebe a indicação quase sempre pesquisa o nome antes de chamar");
    expect(p).not.toContain("parece RESPOSTA AUTOMÁTICA");
    expect(botSystemPrompt({ catalog: "-", company: "X", objectionsLeft: 2, offered: [], meeting: null, meetingMinutes: 30, autoReply: true })).toContain("parece RESPOSTA AUTOMÁTICA");
  });
});

describe("pivô para site com SEO + GEO e freio de interrogatório (D-097)", () => {
  it("conta respostas seguidas do bot que terminam em pergunta (resposta em 2 partes conta 1)", async () => {
    const { questionStreak } = await import("@/lib/bot/rules");
    const h = (rows: [string, string, string?][]) => rows.map(([direction, content, sent_by]) => ({ direction, content, sent_by: sent_by ?? (direction === "outbound" ? "bot" : null) }));
    // mais nova primeiro
    expect(questionStreak(h([["inbound", "Já temos"], ["outbound", "O que mudaria se tivessem um sistema?"], ["inbound", "planilhas"], ["outbound", "Como acompanham o histórico?"], ["outbound", "Ter planilhas ajuda."], ["inbound", "aguarda"], ["outbound", "O que acontece com esses contatos? 🙂"], ["inbound", "oi"], ["outbound", "Oi! Vi o site de vocês."]]))).toBe(3);
    expect(questionStreak(h([["inbound", "ok"], ["outbound", "Faz sentido, valeu!"], ["inbound", "x"], ["outbound", "Como?"]]))).toBe(0);
    expect(questionStreak(h([["inbound", "ok"], ["outbound", "Como?"], ["outbound", "Oi, aqui é a equipe", "human"], ["outbound", "Qual?"]]))).toBe(1);
    expect(questionStreak([])).toBe(0);
  });
  it("prompt: troca de hipótese (site com SEO + GEO, franquia), 'já temos' não é negativa definitiva antes da troca, bloco de interrogatório a partir de 2", async () => {
    const { botSystemPrompt } = await import("@/lib/bot/rules");
    const base = { catalog: "-", company: "X", objectionsLeft: 2, offered: [], meeting: null, meetingMinutes: 30 };
    const p = botSystemPrompt(base);
    expect(p).toContain("HIPÓTESE SITE (SEO + GEO)");
    expect(p).toContain("TROQUE DE HIPÓTESE quando o cliente negar a dor");
    expect(p).toContain("atendimento tranquilo + controle em planilhas → automação/painel das planilhas");
    expect(p).toContain("também montamos soluções sob medida");
    expect(p).toContain("página própria da unidade");
    expect(p).toContain("NÃO é negativa definitiva quando o cliente só disse que não precisa DAQUELA solução");
    expect(p).not.toContain("perguntas seguidas\n");
    expect(botSystemPrompt({ ...base, questionStreak: 1 })).not.toContain("## Você já fez");
    expect(botSystemPrompt({ ...base, questionStreak: 3 })).toContain("## Você já fez 3 perguntas seguidas");
  });
});

describe("cota extra só hoje (D-099)", () => {
  it("soma ao aquecimento só no dia marcado, até 30", async () => {
    const { limitToday, extraQuotaToday } = await import("@/lib/bot/rules");
    const s = { warmup_started_on: "2026-12-21", daily_limit: 40, extra_quota: 5, extra_quota_on: "2026-12-23" };
    expect(limitToday(s, "2026-12-23")).toBe(15);
    expect(limitToday(s, "2026-12-24")).toBe(10);
    expect(extraQuotaToday({ ...s, extra_quota: 99 }, "2026-12-23")).toBe(30);
    expect(limitToday({ ...s, warmup_started_on: "2026-11-01" }, "2026-12-23")).toBe(45);
    expect(limitToday({ warmup_started_on: null, daily_limit: 40 }, "2026-12-23")).toBe(10);
  });
});
