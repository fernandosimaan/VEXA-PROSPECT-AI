"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getActionUser } from "@/lib/auth/user";
import { createAdminClient } from "@/lib/supabase/admin";
import { uuidSchema } from "@/lib/crm/validation";
import { BUCKET, CATEGORIES, checkFile, storagePath } from "@/lib/documents/rules";

// O bucket é privado e não tem políticas para usuários: todo acesso passa por aqui, depois de getActionUser(),
// com o cliente service_role restrito ao bucket de arquivos e à tabela documents (mesmo padrão da D-062).

const prepareSchema = z.object({
  name: z.string().trim().min(1).max(200),
  size: z.number().int().positive(),
  category: z.enum(Object.keys(CATEGORIES) as [string, ...string[]]),
  companyId: uuidSchema.nullable(),
  notes: z.string().trim().max(500).nullable(),
});

export type PrepareResult = { ok: true; id: string; path: string; token: string } | { ok: false; error: string };

/** 1º passo: valida, registra (ainda invisível) e devolve um link assinado para o navegador enviar o arquivo direto. */
export async function prepareUploadAction(input: z.input<typeof prepareSchema>): Promise<PrepareResult> {
  const user = await getActionUser();
  if (!user) return { ok: false, error: "Sua sessão expirou. Entre novamente." };
  const parsed = prepareSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Dados do arquivo inválidos." };
  const d = parsed.data;
  const check = checkFile({ name: d.name, size: d.size });
  if (!check.ok) return { ok: false, error: check.error };

  const db = createAdminClient();
  const id = randomUUID();
  const path = storagePath(id, d.name);
  const { error } = await db.from("documents").insert({
    id, name: d.name, storage_path: path, size_bytes: d.size, mime_type: check.mime, category: d.category,
    company_id: d.companyId, notes: d.notes || null, uploaded_by: user.id,
  });
  if (error) return { ok: false, error: "Não foi possível registrar o arquivo." };
  const { data, error: e2 } = await db.storage.from(BUCKET).createSignedUploadUrl(path);
  if (e2 || !data) {
    await db.from("documents").delete().eq("id", id);
    return { ok: false, error: "Não foi possível preparar o envio." };
  }
  return { ok: true, id, path, token: data.token };
}

/** 2º passo: confere no armazenamento que o arquivo chegou (tamanho real) e o torna visível. */
export async function confirmUploadAction(id: string): Promise<{ ok: boolean; error?: string }> {
  const user = await getActionUser();
  if (!user) return { ok: false, error: "Sua sessão expirou." };
  if (!uuidSchema.safeParse(id).success) return { ok: false, error: "Arquivo inválido." };
  const db = createAdminClient();
  const { data: doc } = await db.from("documents").select("id, storage_path, uploaded_by, uploaded").eq("id", id).maybeSingle();
  if (!doc || doc.uploaded_by !== user.id) return { ok: false, error: "Arquivo não encontrado." };
  if (doc.uploaded) return { ok: true };
  const { data: info, error } = await db.storage.from(BUCKET).info(doc.storage_path);
  if (error || !info) return { ok: false, error: "O arquivo não chegou ao armazenamento. Tente de novo." };
  const size = Number((info as { size?: number }).size ?? 0);
  await db.from("documents").update({ uploaded: true, ...(size > 0 ? { size_bytes: size } : {}) }).eq("id", id);
  revalidatePath("/arquivos");
  return { ok: true };
}

/** Download: link assinado válido por 60 s, com o nome original do arquivo. */
export async function downloadUrlAction(id: string): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const user = await getActionUser();
  if (!user) return { ok: false, error: "Sua sessão expirou." };
  if (!uuidSchema.safeParse(id).success) return { ok: false, error: "Arquivo inválido." };
  const db = createAdminClient();
  const { data: doc } = await db.from("documents").select("name, storage_path, uploaded").eq("id", id).maybeSingle();
  if (!doc?.uploaded) return { ok: false, error: "Arquivo não encontrado." };
  const { data, error } = await db.storage.from(BUCKET).createSignedUrl(doc.storage_path, 60, { download: doc.name });
  if (error || !data) return { ok: false, error: "Não foi possível gerar o download." };
  return { ok: true, url: data.signedUrl };
}

/** Excluir: quem enviou ou um administrador. Apaga do armazenamento e do CRM. */
export async function deleteDocumentAction(id: string): Promise<{ ok: boolean; error?: string }> {
  const user = await getActionUser();
  if (!user) return { ok: false, error: "Sua sessão expirou." };
  if (!uuidSchema.safeParse(id).success) return { ok: false, error: "Arquivo inválido." };
  const db = createAdminClient();
  const { data: doc } = await db.from("documents").select("storage_path, uploaded_by").eq("id", id).maybeSingle();
  if (!doc) return { ok: false, error: "Arquivo não encontrado." };
  if (doc.uploaded_by !== user.id && user.role !== "admin") return { ok: false, error: "Só quem enviou ou um administrador pode excluir." };
  const { error } = await db.storage.from(BUCKET).remove([doc.storage_path]);
  if (error) return { ok: false, error: "Não foi possível excluir do armazenamento." };
  await db.from("documents").delete().eq("id", id);
  revalidatePath("/arquivos");
  return { ok: true };
}
