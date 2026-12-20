import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "./helpers/fake-supabase";
import { checkFile, formatSize, storagePath } from "@/lib/documents/rules";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const h = vi.hoisted(() => ({
  user: null as null | { id: string; role: string }, db: null as unknown,
  storage: { createSignedUploadUrl: vi.fn(), info: vi.fn(), createSignedUrl: vi.fn(), remove: vi.fn() },
}));
vi.mock("@/lib/auth/user", () => ({ getActionUser: async () => h.user }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => Object.assign(h.db as object, { storage: { from: () => h.storage } }) }));
import { confirmUploadAction, deleteDocumentAction, downloadUrlAction, prepareUploadAction } from "@/lib/documents/actions";

describe("regras de arquivos", () => {
  it("aceita tipos de documento e define o MIME pela extensão", () => {
    expect(checkFile({ name: "Contrato Final.PDF", size: 1000 })).toEqual({ ok: true, mime: "application/pdf" });
    expect(checkFile({ name: "planilha.xlsx", size: 5 })).toMatchObject({ ok: true });
  });
  it("recusa executáveis, HTML, vazio e acima de 20 MB", () => {
    for (const n of ["virus.exe", "pagina.html", "script.js", "sem-extensao"]) expect(checkFile({ name: n, size: 10 }).ok).toBe(false);
    expect(checkFile({ name: "a.pdf", size: 0 }).ok).toBe(false);
    expect(checkFile({ name: "a.pdf", size: 21 * 1024 * 1024 }).ok).toBe(false);
  });
  it("caminho seguro: sem acentos, espaços ou ../", () => {
    const p = storagePath("id-1", "../../Contrato São José (v2).pdf", new Date("2026-12-20T03:00:00Z"));
    expect(p).toBe("2026/12/id-1/Contrato-Sao-Jose-v2.pdf");
    expect(p).not.toContain("..");
  });
  it("tamanho legível", () => { expect(formatSize(512)).toBe("512 B"); expect(formatSize(2.5 * 1024 * 1024)).toBe("2,5 MB"); });
});

describe("envio, download e exclusão", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.user = { id: "u1", role: "sales" };
    h.db = fakeSupabase({ documents: [] }).client;
    h.storage.createSignedUploadUrl.mockResolvedValue({ data: { token: "TK", path: "x" }, error: null });
    h.storage.info.mockResolvedValue({ data: { size: 1234 }, error: null });
    h.storage.createSignedUrl.mockResolvedValue({ data: { signedUrl: "https://signed" }, error: null });
    h.storage.remove.mockResolvedValue({ data: [], error: null });
  });
  const rows = () => fakeRows();
  let fakeRows: () => Record<string, unknown>[];
  beforeEach(() => { const f = fakeSupabase({ documents: [] }); h.db = f.client; fakeRows = () => f.rows("documents"); });

  it("prepara (invisível), confirma com o tamanho real e libera o download de 60 s", async () => {
    const p = await prepareUploadAction({ name: "Contrato.pdf", size: 1000, category: "contrato", companyId: null, notes: null });
    expect(p).toMatchObject({ ok: true, token: "TK" });
    expect(rows()[0]).toMatchObject({ mime_type: "application/pdf", uploaded_by: "u1" });
    expect(rows()[0].uploaded).not.toBe(true);
    expect((await downloadUrlAction((p as { id: string }).id)).ok).toBe(false); // ainda não confirmado
    expect(await confirmUploadAction((p as { id: string }).id)).toEqual({ ok: true });
    expect(rows()[0]).toMatchObject({ uploaded: true, size_bytes: 1234 });
    expect(await downloadUrlAction((p as { id: string }).id)).toEqual({ ok: true, url: "https://signed" });
    expect(h.storage.createSignedUrl).toHaveBeenCalledWith(expect.stringMatching(/Contrato\.pdf$/), 60, { download: "Contrato.pdf" });
  });
  it("recusa sem sessão, tipo proibido e confirmação por outra pessoa", async () => {
    h.user = null;
    expect((await prepareUploadAction({ name: "a.pdf", size: 1, category: "outro", companyId: null, notes: null })).ok).toBe(false);
    h.user = { id: "u1", role: "sales" };
    expect(await prepareUploadAction({ name: "a.exe", size: 1, category: "outro", companyId: null, notes: null })).toMatchObject({ ok: false, error: expect.stringMatching(/não permitido/) });
    const p = await prepareUploadAction({ name: "a.pdf", size: 1, category: "outro", companyId: null, notes: null });
    h.user = { id: "u2", role: "sales" };
    expect((await confirmUploadAction((p as { id: string }).id)).ok).toBe(false);
  });
  it("arquivo que não chegou ao armazenamento não fica visível", async () => {
    h.storage.info.mockResolvedValue({ data: null, error: { message: "not found" } });
    const p = await prepareUploadAction({ name: "a.pdf", size: 1, category: "outro", companyId: null, notes: null });
    expect((await confirmUploadAction((p as { id: string }).id)).ok).toBe(false);
    expect(rows()[0].uploaded).not.toBe(true);
  });
  it("excluir: só quem enviou ou admin; apaga do armazenamento e do CRM", async () => {
    const p = await prepareUploadAction({ name: "a.pdf", size: 1, category: "outro", companyId: null, notes: null });
    const id = (p as { id: string }).id;
    h.user = { id: "u2", role: "sales" };
    expect((await deleteDocumentAction(id)).ok).toBe(false);
    h.user = { id: "u3", role: "admin" };
    expect((await deleteDocumentAction(id)).ok).toBe(true);
    expect(h.storage.remove).toHaveBeenCalledWith([expect.stringContaining("/a.pdf")]);
    expect(rows()).toHaveLength(0);
  });
});
