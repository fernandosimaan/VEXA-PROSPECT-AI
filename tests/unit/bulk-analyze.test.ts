import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "./helpers/fake-supabase";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const h = vi.hoisted(() => ({ user: { id: "u1", role: "sales" } as null | { id: string; role: string }, db: null as unknown, audit: vi.fn() }));
vi.mock("@/lib/auth/user", () => ({ getActionUser: async () => h.user }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => h.db }));
vi.mock("@/lib/auditor/run", () => ({ auditCompany: h.audit }));
import { analyzeUnscoredBatchAction } from "@/lib/auditor/actions";

const U = (n: string) => `00000000-0000-4000-8000-${n.padStart(12, "0")}`;
const co = (n: string, o: Record<string, unknown> = {}) => ({ id: U(n), name: n, archived_at: null, do_not_contact: false, scored_at: null, created_at: `2026-12-${n.padStart(2, "0")}`, ...o });
beforeEach(() => { vi.clearAllMocks(); h.user = { id: "u1", role: "sales" }; h.audit.mockResolvedValue({ ok: true, score: 60, message: "ok" }); });

describe("analisar todas as empresas sem nota", () => {
  it("lotes de 3, pula as já tentadas (inclusive as que falharam) e informa quantas faltam", async () => {
    h.db = fakeSupabase({ companies: ["1", "2", "3", "4", "5"].map((i) => co(i)).concat([co("9", { scored_at: "x" }), co("8", { do_not_contact: true })]) }).client;
    h.audit.mockImplementation(async (_db: unknown, id: string) => (id === U("4") ? { ok: false, code: "format", message: "fora do formato" } : { ok: true, score: 70, message: "ok" }));
    const r1 = await analyzeUnscoredBatchAction([]);
    expect(r1.items.map((i) => i.name)).toEqual(["5", "4", "3"]);
    expect(r1.remaining).toBe(2);
    const r2 = await analyzeUnscoredBatchAction(r1.items.map((i) => i.id));
    expect(r2.items.map((i) => i.name)).toEqual(["2", "1"]);
    expect(r2.remaining).toBe(0);
    expect(h.audit).not.toHaveBeenCalledWith(expect.anything(), U("9"));
    expect(h.audit).not.toHaveBeenCalledWith(expect.anything(), U("8"));
  });
  it("para quando o orçamento de IA acaba; sem sessão não roda", async () => {
    h.db = fakeSupabase({ companies: ["1", "2", "3"].map((i) => co(i)) }).client;
    h.audit.mockResolvedValueOnce({ ok: false, code: "budget", message: "Limite mensal de IA atingido." });
    const r = await analyzeUnscoredBatchAction([]);
    expect(r.stopped).toMatch(/Limite/);
    expect(r.items).toHaveLength(1);
    h.user = null;
    expect((await analyzeUnscoredBatchAction([])).error).toMatch(/sessão/);
  });
});
