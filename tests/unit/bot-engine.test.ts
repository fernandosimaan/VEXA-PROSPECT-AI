import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "./helpers/fake-supabase";

vi.mock("server-only", () => ({}));
const uaz = vi.hoisted(() => ({ sendText: vi.fn(), downloadMedia: vi.fn() }));
vi.mock("@/lib/bot/uazapi", () => ({ uazConfigured: () => true, instanceToken: () => "TOKEN", sendText: uaz.sendText, downloadMedia: uaz.downloadMedia }));
const ai = vi.hoisted(() => ({ runAi: vi.fn() }));
vi.mock("@/lib/ai/router", () => ({ runAi: ai.runAi }));
const sdr = vi.hoisted(() => ({ generateOutreach: vi.fn() }));
vi.mock("@/lib/sdr/run", () => ({ generateOutreach: sdr.generateOutreach }));

import { handleInbound, outreachTick, partnerPhones, processConversation, resolveCompany } from "@/lib/bot/engine";
import { AiError } from "@/lib/ai/core";

const OWNER = "5561999990001";
const ADMIN = "00000000-0000-4000-8000-0000000000a1";
const settings = (o: Record<string, unknown> = {}) => ({ id: true, replies_enabled: true, outreach_enabled: true, min_score: 45, daily_limit: 40, owner_phone: OWNER, enabled_by: ADMIN, warmup_started_on: null, paused_reason: null, next_outbound_at: null, ...o });
const wh = (phone: string, id: string, text = "oi", extra: Record<string, unknown> = {}) =>
  ({ token: "TOKEN", chat: { wa_chatid: `${phone}@s.whatsapp.net` }, message: { messageid: id, text, messageType: "conversation", fromMe: false, ...extra } });
const reply = (o: Record<string, unknown> = {}) => ({ data: { reply: "Olá! Sou o assistente virtual da Vexa.", handoff: false, handoff_reason: "", interest: "medium", summary: "Conversa inicial.", ...o }, logId: null, cost: 0, model: "g", provider: "google" });
const WEEKDAY = new Date("2026-12-18T10:00:00-03:00"); // sexta, 10h

function setup(extra: Record<string, Record<string, unknown>[]> = {}) {
  const f = fakeSupabase({
    bot_settings: [settings()],
    profiles: [{ id: ADMIN, full_name: "Fernando Alves", role: "admin" }],
    services: [{ name: "Agentes de IA para WhatsApp", description: "Atendimento", problems_solved: "Demora", active: true }],
    ...extra,
  });
  return { f, db: f.client as never };
}

beforeEach(() => {
  vi.clearAllMocks();
  let n = 0;
  uaz.sendText.mockImplementation(async () => `OUT-${++n}`);
  uaz.downloadMedia.mockResolvedValue({ mimeType: "audio/ogg", data: "QQ==" });
  ai.runAi.mockResolvedValue(reply());
});

// ================================================================ vínculo com empresa
describe("vínculo conversa ↔ empresa (sem confusão)", () => {
  it("número do dono nunca é vinculado, mesmo cadastrado numa empresa (caso Primavia)", async () => {
    const { f, db } = setup({ companies: [{ id: "primavia", name: "Consórcios Primavia", phone_normalized: OWNER }], deals: [{ company_id: "primavia", stage: "qualified" }] });
    const r = await handleInbound(db, wh("556199990001", "M1")); // WhatsApp sem o 9
    expect(r.status).toBe("stored");
    expect(f.rows("conversations")[0]).toMatchObject({ company_id: null, summary: expect.stringContaining("número de sócio") });
    expect(f.rows("deals")[0].stage).toBe("qualified");
    expect(f.rows("interactions")).toHaveLength(0);
  });

  it("cliente que só mandou mensagem: vincula se o número é único, mas não mexe no pipeline", async () => {
    const { f, db } = setup({ companies: [{ id: "c1", name: "Cliente Real", phone_normalized: "5561988887777" }], deals: [{ company_id: "c1", stage: "negotiation" }] });
    await handleInbound(db, wh("5561988887777", "M1"));
    expect(f.rows("conversations")[0].company_id).toBe("c1");
    expect(f.rows("deals")[0].stage).toBe("negotiation");
    expect(f.rows("interactions")).toHaveLength(0);
  });

  it("número em duas empresas e nenhuma abordada: não vincula", async () => {
    const { f, db } = setup({ companies: [{ id: "a", phone_normalized: "5561988887777" }, { id: "b", phone_normalized: "5561988887777" }] });
    await handleInbound(db, wh("5561988887777", "M1"));
    expect(f.rows("conversations")[0]).toMatchObject({ company_id: null, summary: expect.stringContaining("mais de uma empresa") });
  });

  it("número em duas empresas, uma abordada pelo bot: vincula à abordada e registra a resposta", async () => {
    const { f, db } = setup({
      companies: [{ id: "a", phone_normalized: "5561988887777" }, { id: "b", phone_normalized: "5561988887777" }],
      outreach_messages: [{ company_id: "b", channel: "whatsapp", status: "sent", content: "oi" }],
      deals: [{ company_id: "b", stage: "contacted" }, { company_id: "a", stage: "qualified" }],
    });
    await handleInbound(db, wh("5561988887777", "M1", "tenho interesse"));
    expect(f.rows("conversations")[0].company_id).toBe("b");
    expect(f.rows("deals").find((d) => d.company_id === "b")!.stage).toBe("replied");
    expect(f.rows("deals").find((d) => d.company_id === "a")!.stage).toBe("qualified");
    expect(f.rows("interactions")).toEqual([expect.objectContaining({ company_id: "b", direction: "inbound", content: "tenho interesse" })]);
  });

  it("WhatsApp sem o 9 encontra a empresa cadastrada com o 9", async () => {
    const { f, db } = setup({ companies: [{ id: "c1", phone_normalized: "5561988887777" }] });
    await handleInbound(db, wh("556188887777", "M1"));
    expect(f.rows("conversations")[0].company_id).toBe("c1");
  });

  it("empresa arquivada não é vinculada", async () => {
    const { db } = setup({ companies: [{ id: "c1", phone_normalized: "5561988887777", archived_at: "2026-01-01" }] });
    expect((await resolveCompany(db, "5561988887777", OWNER)).companyId).toBeNull();
  });

  it("segunda mensagem não duplica interação nem cria outra conversa", async () => {
    const { f, db } = setup({ companies: [{ id: "b", phone_normalized: "5561988887777" }], outreach_messages: [{ company_id: "b", channel: "whatsapp", status: "sent", content: "oi" }], deals: [{ company_id: "b", stage: "contacted" }] });
    await handleInbound(db, wh("5561988887777", "M1"));
    await handleInbound(db, wh("5561988887777", "M2"));
    expect(f.rows("conversations")).toHaveLength(1);
    expect(f.rows("interactions")).toHaveLength(1);
    expect(f.rows("conversation_messages")).toHaveLength(2);
  });
});

// ================================================================ entrada
describe("entrada (webhook)", () => {
  it("mesma mensagem duas vezes → duplicada, gravada uma vez", async () => {
    const { f, db } = setup();
    await handleInbound(db, wh("5561988887777", "M1"));
    expect((await handleInbound(db, wh("5561988887777", "M1"))).status).toBe("duplicate");
    expect(f.rows("conversation_messages")).toHaveLength(1);
  });
  it("token de outra instância é recusado e nada é gravado", async () => {
    const { f, db } = setup();
    expect((await handleInbound(db, { ...wh("5561988887777", "M1"), token: "OUTRO" })).status).toBe("unauthorized");
    expect(f.rows("conversations")).toHaveLength(0);
  });
  it.each([
    ["enviada por nós", { fromMe: true }],
    ["enviada pela API", { wasSentByApi: true }],
    ["reação", { messageType: "ReactionMessage" }],
  ])("ignora %s", async (_n, extra) => {
    const { f, db } = setup();
    expect((await handleInbound(db, wh("5561988887777", "M1", "oi", extra))).status).toBe("ignored");
    expect(f.rows("conversations")).toHaveLength(0);
  });
  it("ignora grupo", async () => {
    const { f, db } = setup();
    expect((await handleInbound(db, { token: "TOKEN", chat: { wa_chatid: "1203@g.us" }, message: { messageid: "G1", text: "oi", messageType: "conversation" } })).status).toBe("ignored");
    expect(f.rows("conversations")).toHaveLength(0);
  });
  it("SAIR de lead abordado: não contatar + confirmação", async () => {
    const { f, db } = setup({ companies: [{ id: "b", phone_normalized: "5561988887777" }], outreach_messages: [{ company_id: "b", channel: "whatsapp", status: "sent", content: "oi" }], deals: [{ company_id: "b", stage: "contacted" }] });
    expect((await handleInbound(db, wh("5561988887777", "M1", "SAIR"))).status).toBe("opted_out");
    expect(f.rows("companies")[0].do_not_contact).toBe(true);
    expect(f.rows("conversations")[0].status).toBe("opted_out");
    expect(uaz.sendText).toHaveBeenCalledTimes(1);
  });
  it("'não quero' de cliente que não foi abordado não marca a empresa como não contatar", async () => {
    const { f, db } = setup({ companies: [{ id: "c1", phone_normalized: "5561988887777" }] });
    await handleInbound(db, wh("5561988887777", "M1", "não quero"));
    expect(f.rows("companies")[0].do_not_contact).toBe(false);
    expect(f.rows("conversations")[0].status).toBe("opted_out");
  });
  it("conversa encerrada volta para o bot quando a pessoa escreve de novo", async () => {
    const { f, db } = setup({ conversations: [{ phone: "5561988887777", status: "closed", last_inbound_at: "2026-12-01" }] });
    await handleInbound(db, wh("5561988887777", "M9"));
    expect(f.rows("conversations")[0].status).toBe("bot");
  });
});

// ================================================================ resposta
async function inbound(db: never, ...ids: string[]) {
  let r;
  for (const id of ids) r = await handleInbound(db, wh("5561988887777", id, `msg ${id}`));
  return r!;
}

describe("resposta do bot", () => {
  it("junta mensagens seguidas: só a última chamada responde, uma vez", async () => {
    const { f, db } = setup();
    const r = await inbound(db, "M1", "M2");
    expect((await processConversation(db, r.conversation_id!, "M1")).status).toBe("skipped");
    expect((await processConversation(db, r.conversation_id!, "M2")).status).toBe("replied");
    expect(ai.runAi).toHaveBeenCalledTimes(1);
    expect(String(ai.runAi.mock.calls[0][0].prompt)).toMatch(/msg M1[\s\S]*msg M2/);
    expect(f.rows("conversation_messages").filter((m) => m.direction === "inbound").every((m) => m.processed)).toBe(true);
    expect((await processConversation(db, r.conversation_id!, "M2")).status).toBe("skipped");
  });
  it("respostas desligadas: não chama IA nem envia", async () => {
    const { f, db } = setup();
    f.rows("bot_settings")[0].replies_enabled = false;
    const r = await inbound(db, "M1");
    expect((await processConversation(db, r.conversation_id!, "M1")).reason).toMatch(/desligadas/);
    expect(ai.runAi).not.toHaveBeenCalled();
    expect(uaz.sendText).not.toHaveBeenCalled();
  });
  it("conversa com humano: bot fica quieto", async () => {
    const { f, db } = setup();
    const r = await inbound(db, "M1");
    f.rows("conversations")[0].status = "human";
    expect((await processConversation(db, r.conversation_id!, "M1")).status).toBe("skipped");
    expect(uaz.sendText).not.toHaveBeenCalled();
  });
  it("usa os dados da empresa vinculada certa", async () => {
    const { db } = setup({ companies: [{ id: "b", name: "OdontoMaxx", phone_normalized: "5561988887777" }], outreach_messages: [{ company_id: "b", channel: "whatsapp", status: "sent", content: "oi" }], audits: [{ company_id: "b", version: 1, summary: "Clínica com site" }] });
    const r = await inbound(db, "M1");
    await processConversation(db, r.conversation_id!, "M1");
    const sys = String(ai.runAi.mock.calls[0][0].system);
    expect(sys).toContain("OdontoMaxx");
    expect(sys).toContain("Clínica com site");
    expect(sys).toContain("Fernando");
  });
  it("sem vínculo: avisa a IA que não sabe qual empresa é", async () => {
    const { db } = setup();
    const r = await inbound(db, "M1");
    await processConversation(db, r.conversation_id!, "M1");
    expect(String(ai.runAi.mock.calls[0][0].system)).toContain("sem cadastro");
  });
  it("transferência: avisa o cliente, cria tarefa urgente, avisa o dono e para o bot", async () => {
    const { f, db } = setup({ companies: [{ id: "b", name: "OdontoMaxx", phone_normalized: "5561988887777" }], outreach_messages: [{ company_id: "b", channel: "whatsapp", status: "sent", content: "oi" }] });
    ai.runAi.mockResolvedValue(reply({ reply: "O Fernando vai continuar por aqui.", handoff: true, handoff_reason: "Perguntou preço", interest: "high", summary: "Quer saber valores." }));
    const r = await inbound(db, "M1");
    expect((await processConversation(db, r.conversation_id!, "M1")).status).toBe("handoff");
    expect(f.rows("conversations")[0]).toMatchObject({ status: "human", handoff_reason: "Perguntou preço", interest: "high" });
    expect(f.rows("tasks")).toEqual([expect.objectContaining({ company_id: "b", priority: "urgent", assigned_to: ADMIN, title: expect.stringContaining("OdontoMaxx") })]);
    const to = uaz.sendText.mock.calls.map((c) => c[0]);
    expect(to).toEqual(["5561988887777", OWNER]);
    expect(String(uaz.sendText.mock.calls[1][1])).toMatch(/Perguntou preço[\s\S]*wa\.me\/5561988887777/);
  });
  it("falha da IA: não responde o cliente, passa para humano e avisa o dono", async () => {
    const { f, db } = setup();
    ai.runAi.mockRejectedValue(new AiError("auth", "Créditos do Gemini esgotados"));
    const r = await inbound(db, "M1");
    expect((await processConversation(db, r.conversation_id!, "M1")).status).toBe("error");
    expect(f.rows("conversations")[0].status).toBe("human");
    expect(f.rows("tasks")).toHaveLength(1);
    expect(uaz.sendText.mock.calls.map((c) => c[0])).toEqual([OWNER]);
  });
  it("sem interesse: encerra a conversa", async () => {
    const { f, db } = setup();
    ai.runAi.mockResolvedValue(reply({ interest: "none", reply: "Obrigado pelo retorno!" }));
    const r = await inbound(db, "M1");
    await processConversation(db, r.conversation_id!, "M1");
    expect(f.rows("conversations")[0].status).toBe("closed");
  });
  it("áudio é baixado e enviado à IA", async () => {
    const { db } = setup();
    const r = await handleInbound(db, wh("5561988887777", "A1", "", { messageType: "AudioMessage", mediaType: "ptt" }));
    await processConversation(db, r.conversation_id!, "A1");
    expect(uaz.downloadMedia).toHaveBeenCalledWith("A1");
    expect(ai.runAi.mock.calls[0][0].attachments).toEqual([{ mimeType: "audio/ogg", data: "QQ==" }]);
  });
  it("resposta longa vira até 2 mensagens, todas registradas", async () => {
    const { f, db } = setup();
    ai.runAi.mockResolvedValue(reply({ reply: "Oi!\n\nPosso te contar como funciona?\n\nÉ rapidinho." }));
    const r = await inbound(db, "M1");
    expect((await processConversation(db, r.conversation_id!, "M1")).parts).toBe(2);
    expect(f.rows("conversation_messages").filter((m) => m.direction === "outbound")).toHaveLength(2);
  });
});

// ================================================================ primeiro contato automático
const lead = (o: Record<string, unknown>) => ({ name: "Lead", lead_score: 60, phone_normalized: "5561911112222", scored_at: "2026-12-10", ...o });

describe("primeiro contato automático", () => {
  beforeEach(() => {
    sdr.generateOutreach.mockImplementation(async (db: { from: (t: string) => { insert: (r: unknown) => { select: () => { single: () => Promise<{ data: { id: string } }> } } } }, companyId: string) => {
      const { data } = await db.from("outreach_messages").insert({ company_id: companyId, channel: "whatsapp", content: "Olá! Sou o assistente virtual da Vexa Flows." }).select().single();
      return { ok: true, outreachId: data.id, message: "ok" };
    });
  });

  it("desligado, sem responsável ou fora da janela → não envia", async () => {
    const off = setup(); off.f.rows("bot_settings")[0].outreach_enabled = false;
    expect((await outreachTick(off.db, WEEKDAY)).status).toBe("skipped");
    const noAdmin = setup(); noAdmin.f.rows("bot_settings")[0].enabled_by = null;
    expect((await outreachTick(noAdmin.db, WEEKDAY)).reason).toMatch(/administrador/);
    const sat = setup({ companies: [lead({})] });
    expect((await outreachTick(sat.db, new Date("2026-12-19T10:00:00-03:00"))).reason).toMatch(/janela/);
    expect(uaz.sendText).not.toHaveBeenCalled();
  });

  it("escolhe o lead certo: ignora não contatar, fixo, nota baixa, arquivado, já abordado, número em conversa, número do dono e telefone já abordado em outra empresa", async () => {
    const { f, db } = setup({
      companies: [
        lead({ id: "dnc", lead_score: 99, do_not_contact: true }),
        lead({ id: "fixo", lead_score: 98, phone_normalized: "556133334444" }),
        lead({ id: "baixa", lead_score: 40, phone_normalized: "5561900000001" }),
        lead({ id: "arq", lead_score: 97, phone_normalized: "5561900000002", archived_at: "2026-01-01" }),
        lead({ id: "jafoi", lead_score: 96, phone_normalized: "5561900000003" }),
        lead({ id: "emconversa", lead_score: 95, phone_normalized: "5561900000004" }),
        lead({ id: "dono", lead_score: 94, phone_normalized: OWNER }),
        lead({ id: "irmao1", lead_score: 93, phone_normalized: "5561900000005" }),
        lead({ id: "irmao2", lead_score: 92, phone_normalized: "5561900000005" }),
        lead({ id: "certo", name: "Lead Certo", lead_score: 70, phone_normalized: "5561900000006" }),
      ],
      outreach_messages: [
        { company_id: "jafoi", channel: "whatsapp", status: "sent", content: "x" },
        { company_id: "irmao1", channel: "whatsapp", status: "sent", content: "x" },
      ],
      conversations: [{ phone: "556100000004", company_id: null }, { phone: "5561900000004" }],
    });
    const r = await outreachTick(db, WEEKDAY);
    expect(r).toMatchObject({ status: "sent", company: "Lead Certo" });
    expect(uaz.sendText).toHaveBeenCalledWith("5561900000006", expect.any(String), expect.any(Number));
    const conv = f.rows("conversations").find((c) => c.phone === "5561900000006")!;
    expect(conv.company_id).toBe("certo");
  });

  it("envio registra tudo: aprovada automaticamente pelo admin, enviada, conversa, pipeline, interação, aquecimento e intervalo", async () => {
    const { f, db } = setup({ companies: [lead({ id: "L" })] });
    expect((await outreachTick(db, WEEKDAY)).status).toBe("sent");
    expect(f.rows("outreach_messages")[0]).toMatchObject({ status: "sent", auto_approved: true, approved_by: ADMIN, sent_at: expect.any(String) });
    expect(f.rows("deals")[0]).toMatchObject({ company_id: "L", stage: "contacted", responsible_user: ADMIN });
    expect(f.rows("interactions")[0]).toMatchObject({ company_id: "L", direction: "outbound" });
    expect(f.rows("conversation_messages")[0]).toMatchObject({ direction: "outbound", external_id: "OUT-1" });
    const s = f.rows("bot_settings")[0];
    expect(s.warmup_started_on).toBe("2026-12-18");
    const gap = (Date.parse(String(s.next_outbound_at)) - WEEKDAY.getTime()) / 60000;
    expect(gap).toBeGreaterThanOrEqual(4); expect(gap).toBeLessThanOrEqual(12);
  });

  it("logo depois → espera o intervalo; não manda dois ao mesmo tempo", async () => {
    const { db } = setup({ companies: [lead({ id: "L1", phone_normalized: "5561900000010" }), lead({ id: "L2", phone_normalized: "5561900000011" })] });
    expect((await outreachTick(db, WEEKDAY)).status).toBe("sent");
    expect((await outreachTick(db, new Date(WEEKDAY.getTime() + 60_000))).reason).toMatch(/intervalo/);
    expect(uaz.sendText).toHaveBeenCalledTimes(1);
  });

  it("usa rascunho de WhatsApp existente em vez de gerar outro", async () => {
    const { f, db } = setup({ companies: [lead({ id: "L" })], outreach_messages: [{ company_id: "L", channel: "whatsapp", status: "draft", content: "Rascunho revisado" }] });
    await outreachTick(db, WEEKDAY);
    expect(sdr.generateOutreach).not.toHaveBeenCalled();
    expect(uaz.sendText).toHaveBeenCalledWith("5561911112222", "Rascunho revisado", expect.any(Number));
    expect(f.rows("outreach_messages")).toHaveLength(1);
  });

  it("limite do dia (aquecimento da 1ª semana = 10)", async () => {
    const sent = Array.from({ length: 10 }, (_, i) => ({ company_id: `x${i}`, channel: "whatsapp", status: "sent", auto_approved: true, sent_at: "2026-12-18T12:00:00.000Z", content: "x" }));
    const { db } = setup({ companies: [lead({ id: "L" })], outreach_messages: sent });
    expect((await outreachTick(db, WEEKDAY)).reason).toMatch(/limite do dia atingido \(10\)/);
  });

  it("falha de envio vira 'rejeitada'; 3 seguidas pausam e avisam o dono", async () => {
    const { f, db } = setup({ companies: [lead({ id: "L1", phone_normalized: "5561900000020" }), lead({ id: "L2", phone_normalized: "5561900000021" }), lead({ id: "L3", phone_normalized: "5561900000022" }), lead({ id: "L4", phone_normalized: "5561900000023" })] });
    uaz.sendText.mockImplementation(async (to: string) => { if (to === OWNER) return "W"; throw new Error("número não existe"); });
    let t = WEEKDAY.getTime();
    for (let i = 0; i < 3; i++) { expect((await outreachTick(db, new Date(t))).status).toBe("error"); t += 13 * 60_000; }
    expect(f.rows("outreach_messages").every((m) => m.status === "rejected" && String(m.rejected_reason).startsWith("Falha de envio"))).toBe(true);
    const r = await outreachTick(db, new Date(t));
    expect(r.status).toBe("paused");
    expect(f.rows("bot_settings")[0].paused_reason).toMatch(/falhas/);
    expect(uaz.sendText).toHaveBeenLastCalledWith(OWNER, expect.stringContaining("pausados"));
    expect((await outreachTick(db, new Date(t + 60 * 60_000))).status).toBe("paused");
  });

  it("3 pedidos de saída no dia pausam os envios", async () => {
    const opted = ["5561900000031", "5561900000032", "5561900000033"].map((phone) => ({ phone, status: "opted_out", updated_at: "2026-12-18T12:30:00.000Z" }));
    const { db } = setup({ companies: [lead({ id: "L" })], conversations: opted });
    expect((await outreachTick(db, WEEKDAY)).status).toBe("paused");
  });
});

describe("vários sócios recebem avisos (notify_phones)", () => {
  const SOCIO = "5561999990002";
  it("partnerPhones usa notify_phones, cai no legado e remove duplicados", () => {
    expect(partnerPhones({ notify_phones: [OWNER, SOCIO, OWNER], owner_phone: OWNER })).toEqual([OWNER, SOCIO]);
    expect(partnerPhones({ notify_phones: [], owner_phone: OWNER })).toEqual([OWNER]);
    expect(partnerPhones({ notify_phones: null, owner_phone: null })).toEqual([]);
  });
  it("número de qualquer sócio (com ou sem o 9) nunca é vinculado a empresa", async () => {
    const { db } = setup({ companies: [{ id: "x", name: "Empresa X", phone_normalized: "556199990002" }] });
    const r = await resolveCompany(db, "556199990002", [OWNER, SOCIO]);
    expect(r.companyId).toBeNull();
    expect(r.reason).toBe("número de sócio");
  });
  it("número que não é de sócio continua sendo resolvido normalmente", async () => {
    const { db } = setup({ companies: [{ id: "x", name: "Empresa X", phone_normalized: "5561988887777" }] });
    expect((await resolveCompany(db, "5561988887777", [OWNER, SOCIO])).companyId).toBe("x");
  });
});

describe("avisos e abordagem com dois sócios", () => {
  const SOCIO = "5561999990002";
  it("transferência avisa os dois sócios; falha no envio para um não impede o outro", async () => {
    const { db } = setup({ bot_settings: [settings({ notify_phones: [OWNER, SOCIO] })] });
    uaz.sendText.mockImplementation(async (to: string) => { if (to === OWNER) throw new Error("falhou"); return "X"; });
    ai.runAi.mockResolvedValue(reply({ reply: "Vou chamar a equipe.", handoff: true, handoff_reason: "Pediu humano", interest: "high" }));
    const r = await inbound(db, "M1");
    await processConversation(db, r.conversation_id!, "M1");
    const to = uaz.sendText.mock.calls.map((c) => c[0]);
    expect(to).toEqual(expect.arrayContaining([OWNER, SOCIO]));
    expect(to.filter((x) => x === SOCIO)).toHaveLength(1);
  });
  it("a abordagem automática nunca escolhe o número do sócio (nem a variante sem o 9)", async () => {
    const { db } = setup({
      bot_settings: [settings({ notify_phones: [OWNER, SOCIO] })],
      companies: [
        lead({ id: "socio", lead_score: 99, phone_normalized: "556199990002" }),
        lead({ id: "certo", name: "Lead Certo", lead_score: 70, phone_normalized: "5561900000006" }),
      ],
    });
    expect(await outreachTick(db, WEEKDAY)).toMatchObject({ status: "sent", company: "Lead Certo" });
  });
});
