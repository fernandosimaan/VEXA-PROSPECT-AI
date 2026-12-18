import { z } from "zod";

// ---------- Constantes de domínio ----------

export const COMPANY_STATUS = ["new", "qualified", "disqualified", "client", "inactive"] as const;
export type CompanyStatus = (typeof COMPANY_STATUS)[number];

export const COMPANY_STATUS_LABEL: Record<CompanyStatus, string> = {
  new: "Novo",
  qualified: "Qualificado",
  disqualified: "Desqualificado",
  client: "Cliente",
  inactive: "Inativo",
};

export const COMPANY_STATUS_TONE: Record<CompanyStatus, "neutral" | "brand" | "success" | "warning" | "danger"> = {
  new: "brand",
  qualified: "success",
  disqualified: "danger",
  client: "success",
  inactive: "neutral",
};

export const PAGE_SIZE = 20;

// ---------- Normalização (espelha public.normalize_domain / normalize_phone do banco) ----------

export function normalizeDomain(url: string | null | undefined): string | null {
  if (!url) return null;
  const d = url
    .trim()
    .toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, "")
    .replace(/^www\.|[:/?#].*$/g, "");
  return d || null;
}

export function normalizePhone(phone: string | null | undefined): string | null {
  const d = (phone ?? "").replace(/\D/g, "");
  if (!d) return null;
  return d.length === 10 || d.length === 11 ? `55${d}` : d;
}

// ---------- Schemas ----------

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo de ${max} caracteres.`)
    .transform((v) => (v === "" ? null : v));

const optionalUrl = z
  .string()
  .trim()
  .max(300, "URL muito longa.")
  .transform((v) => (v === "" ? null : /^https?:\/\//i.test(v) ? v : `https://${v}`))
  .refine((v) => v === null || z.url({ protocol: /^https?$/ }).safeParse(v).success, "Informe um endereço válido.");

const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .max(200)
  .transform((v) => (v === "" ? null : v))
  .refine((v) => v === null || z.email().safeParse(v).success, "Informe um e-mail válido.");

const optionalPhone = z
  .string()
  .trim()
  .max(30, "Telefone muito longo.")
  .transform((v) => (v === "" ? null : v))
  .refine((v) => v === null || (v.replace(/\D/g, "").length >= 8 && /^[\d\s()+\-.]+$/.test(v)), "Informe um telefone válido.");

export const companySchema = z.object({
  name: z.string().trim().min(2, "Informe o nome da empresa.").max(200, "Máximo de 200 caracteres."),
  website: optionalUrl,
  phone: optionalPhone,
  email: optionalEmail,
  instagram_url: optionalUrl,
  address: optionalText(300),
  city: optionalText(100),
  state: z
    .string()
    .trim()
    .toUpperCase()
    .transform((v) => (v === "" ? null : v))
    .refine((v) => v === null || /^[A-Z]{2}$/.test(v), "Use a sigla do estado (ex.: DF)."),
  segment: optionalText(100),
  status: z.enum(COMPANY_STATUS, { message: "Status inválido." }),
  do_not_contact: z.boolean(),
  notes: optionalText(5000),
});
export type CompanyInput = z.infer<typeof companySchema>;

export const contactSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do contato.").max(150, "Máximo de 150 caracteres."),
  position: optionalText(100),
  email: optionalEmail,
  phone: optionalPhone,
});
export type ContactInput = z.infer<typeof contactSchema>;

export const uuidSchema = z.uuid();

/** Valor entre aspas para filtros or() do PostgREST (vírgulas/parênteses não alteram a consulta). */
export const quoted = (v: string) => `"${v.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;

// ---------- Parâmetros de listagem (vindos da URL) ----------

/** Remove caracteres com significado na sintaxe de filtros do PostgREST e curingas. */
export function sanitizeSearch(q: unknown): string {
  if (typeof q !== "string") return "";
  return q.replace(/[,()*%\\"]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}

type Raw = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export function parseListParams(sp: Raw) {
  const page = Math.max(1, Math.min(10_000, Number.parseInt(first(sp.page) ?? "1", 10) || 1));
  const statusRaw = first(sp.status);
  const status = COMPANY_STATUS.includes(statusRaw as CompanyStatus) ? (statusRaw as CompanyStatus) : undefined;
  return {
    q: sanitizeSearch(first(sp.q)),
    status,
    archived: first(sp.arquivadas) === "1",
    sort: first(sp.ordem) === "nota" ? ("score" as const) : ("recent" as const),
    page,
  };
}
export type ListParams = ReturnType<typeof parseListParams>;
