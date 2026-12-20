// Regras de arquivos (sem dependências de servidor): tipos aceitos, tamanho e caminho seguro no bucket.
export const BUCKET = "vpa-files";
export const MAX_BYTES = 20 * 1024 * 1024;

export const CATEGORIES = {
  contrato: "Contrato", proposta: "Proposta", nota_fiscal: "Nota fiscal", documento: "Documento", imagem: "Imagem", outro: "Outro",
} as const;
export type Category = keyof typeof CATEGORIES;

const TYPES: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  odt: "application/vnd.oasis.opendocument.text", ods: "application/vnd.oasis.opendocument.spreadsheet",
  txt: "text/plain", csv: "text/csv", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", zip: "application/zip",
};
export const ACCEPT = Object.keys(TYPES).map((e) => `.${e}`).join(",");

export const extOf = (name: string) => (name.toLowerCase().match(/\.([a-z0-9]{1,5})$/)?.[1] ?? "");

/** Valida o arquivo e devolve o tipo (MIME) que será gravado — sempre derivado da extensão, nunca do navegador. */
export function checkFile(f: { name: string; size: number }): { ok: true; mime: string } | { ok: false; error: string } {
  const name = f.name.trim();
  if (!name || name.length > 200) return { ok: false, error: "Nome do arquivo inválido (até 200 caracteres)." };
  const mime = TYPES[extOf(name)];
  if (!mime) return { ok: false, error: "Tipo não permitido. Use PDF, Word, Excel, PowerPoint, imagem, texto, CSV ou ZIP." };
  if (!Number.isFinite(f.size) || f.size <= 0) return { ok: false, error: "Arquivo vazio." };
  if (f.size > MAX_BYTES) return { ok: false, error: "Arquivo maior que 20 MB." };
  return { ok: true, mime };
}

/** Caminho no bucket: ano/mês/id/nome-seguro.ext (sem acentos, espaços ou "../"). */
export function storagePath(id: string, name: string, now = new Date()): string {
  const ext = extOf(name);
  const base = name.replace(/\.[^.]+$/, "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9-_]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "arquivo";
  return `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${id}/${base}.${ext}`;
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}
