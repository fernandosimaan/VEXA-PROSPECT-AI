import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "./helpers/fake-supabase";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const h = vi.hoisted(() => ({ user: null as null | { id: string; role: string }, db: null as unknown, sendText: vi.fn(), configured: true }));
vi.mock("@/lib/auth/user", () => ({ getActionUser: async () => h.user }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => h.db }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => h.db }));
vi.mock("@/lib/bot/uazapi", () => ({ sendText: h.sendText, uazConfigured: () => h.configured }));
import { sendManualMessageAction } from "@/lib/bot/actions";

const ID = "11111111-1111-4111-8111-111111111111";
const fd = (text: string, id = ID) => { const f = new FormData(); f.set("id", id); f.set("text", text); return f; };
function setup(conv: Record<string, unknown>, companies: Record<string, unknown>[] = []) {
  const f = fakeSupabase({ conversations: [{ id: ID, phone: "5561988887777", status: "bot", company_id: null, ...conv }], companies, conversation_messages: [] });
  h.db = f.client;
  return f;
}

beforeEach(() => { vi.clearAllMocks(); h.user = { id: "u1", role: "sales" }; h.configured = true; h.sendText.mockResolvedValue("EXT1"); });

describe("responder o cliente pelo CRM", () => {
  it("envia pelo número do bot, grava como Equipe e pausa o bot na conversa", async () => {
    const f = setup({});
    expect(await sendManualMessageAction({}, fd("  Oi, aqui é da equipe Vexa!  "))).toEqual({ ok: true });
    expect(h.sendText).toHaveBeenCalledWith("5561988887777", "Oi, aqui é da equipe Vexa!", 800);
    expect(f.rows("conversation_messages")[0]).toMatchObject({ direction: "outbound", sent_by: "human", external_id: "EXT1", processed: true });
    const conv = f.rows("conversations")[0];
    expect(conv).toMatchObject({ status: "human", handoff_reason: "A equipe respondeu pelo CRM", followup_count: 0 });
    // pausa com prazo: 2 h (padrão) a partir de agora; o bot volta sozinho se a equipe não responder mais
    const ms = new Date(String(conv.bot_paused_until)).getTime() - Date.now();
    expect(ms).toBeGreaterThan(2 * 3_600_000 - 60_000);
    expect(ms).toBeLessThanOrEqual(2 * 3_600_000);
  });
  it("usa as horas configuradas e respeita 'Assumir' (sem prazo)", async () => {
    const f = fakeSupabase({ conversations: [{ id: ID, phone: "5561988887777", status: "bot", company_id: null }], bot_settings: [{ id: true, human_pause_hours: 6 }], conversation_messages: [] });
    h.db = f.client;
    await sendManualMessageAction({}, fd("oi"));
    const ms = new Date(String(f.rows("conversations")[0].bot_paused_until)).getTime() - Date.now();
    expect(Math.round(ms / 3_600_000)).toBe(6);
    const held = setup({ status: "human", handoff_reason: "Assumida manualmente no CRM", bot_paused_until: null });
    await sendManualMessageAction({}, fd("oi de novo"));
    expect(held.rows("conversations")[0]).toMatchObject({ status: "human", handoff_reason: "Assumida manualmente no CRM", bot_paused_until: null });
  });
  it("não envia: sem sessão, texto vazio, contato que pediu para sair, WhatsApp não configurado", async () => {
    setup({});
    h.user = null;
    expect((await sendManualMessageAction({}, fd("oi"))).message).toMatch(/sessão/);
    h.user = { id: "u1", role: "sales" };
    expect((await sendManualMessageAction({}, fd("   "))).errors?.text).toBeTruthy();
    setup({ status: "opted_out" });
    expect((await sendManualMessageAction({}, fd("oi"))).message).toMatch(/não receber/);
    setup({});
    h.configured = false;
    expect((await sendManualMessageAction({}, fd("oi"))).message).toMatch(/não configurado/);
    expect(h.sendText).not.toHaveBeenCalled();
  });
  it("falha no envio: não grava nada e devolve o texto para não perder", async () => {
    const f = setup({});
    h.sendText.mockImplementation(async () => { throw new Error("offline"); });
    const r = await sendManualMessageAction({}, fd("mensagem importante"));
    expect(r).toMatchObject({ message: expect.stringMatching(/offline/), values: { text: "mensagem importante" } });
    expect(f.rows("conversation_messages")).toHaveLength(0);
    expect(f.rows("conversations")[0].status).toBe("bot");
  });
});
