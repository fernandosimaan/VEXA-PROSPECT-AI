import { describe, expect, it } from "vitest";
import {
  companySchema, contactSchema, normalizeDomain, normalizePhone, parseListParams, sanitizeSearch,
} from "@/lib/crm/validation";

const base = {
  name: "Clínica Exemplo", website: "", phone: "", email: "", instagram_url: "", address: "",
  city: "", state: "", segment: "", status: "new", do_not_contact: false, notes: "",
};

describe("normalização igual à do banco (normalize_domain / normalize_phone)", () => {
  // Mesmos casos verificados no Postgres (tests/db/validation*.sql)
  it.each([
    ["https://www.Exemplo-Teste.com.br/x?y", "exemplo-teste.com.br"],
    ["HTTP://site.com:8080/path", "site.com"],
    ["www.loja.com.br", "loja.com.br"],
    ["", null],
    [null, null],
  ])("domínio %s → %s", (i, o) => expect(normalizeDomain(i)).toBe(o));
  it.each([
    ["(11) 98765-4321", "5511987654321"],
    ["61 3333-4444", "556133334444"],
    ["+55 61 99999-0000", "5561999990000"],
    ["", null],
  ])("telefone %s → %s", (i, o) => expect(normalizePhone(i)).toBe(o));
});

describe("companySchema", () => {
  it("campos vazios viram null e site ganha https", () => {
    const c = companySchema.parse({ ...base, website: "vexaflows.com", state: "df" });
    expect(c.website).toBe("https://vexaflows.com");
    expect(c.state).toBe("DF");
    expect(c.email).toBeNull();
    expect(c.city).toBeNull();
  });
  it("rejeita dados inválidos", () => {
    const r = companySchema.safeParse({ ...base, name: "A", email: "x@", state: "Distrito", phone: "abc", status: "hack" });
    expect(r.success).toBe(false);
    if (!r.success) {
      const fields = new Set(r.error.issues.map((i) => i.path[0]));
      for (const f of ["name", "email", "state", "phone", "status"]) expect(fields.has(f)).toBe(true);
    }
  });
  it("rejeita protocolo perigoso", () => {
    expect(companySchema.safeParse({ ...base, website: "javascript:alert(1)" }).success).toBe(false);
  });
});

describe("contactSchema", () => {
  it("valida contato mínimo", () => {
    expect(contactSchema.parse({ name: "Ana", position: "", email: "", phone: "" }).email).toBeNull();
  });
});

describe("parâmetros de listagem", () => {
  it("sanitiza busca contra sintaxe do PostgREST", () => {
    expect(sanitizeSearch("abc,name.eq.x)or(1=1")).toBe("abc name.eq.x or 1=1");
    expect(sanitizeSearch("site.com.br")).toBe("site.com.br");
    expect(sanitizeSearch("%_*")).toBe("_");
  });
  it("página e status seguros", () => {
    expect(parseListParams({ page: "-3", status: "hack" })).toEqual({ q: "", status: undefined, archived: false, sort: "recent", page: 1 });
    expect(parseListParams({ ordem: "nota" }).sort).toBe("score");
    expect(parseListParams({ ordem: "x" }).sort).toBe("recent");
    expect(parseListParams({ page: "2", status: "client", arquivadas: "1", q: "  dentista " }).page).toBe(2);
  });
});

import { quoted } from "@/lib/crm/validation";
describe("quoted (filtros PostgREST)", () => {
  it("escapa aspas e barras", () => {
    expect(quoted('a,b"c\\d.com')).toBe('"a,b\\"c\\\\d.com"');
    expect(quoted("site.com")).toBe('"site.com"');
  });
});

import { describeActivity } from "@/lib/crm/timeline";
describe("linha do tempo", () => {
  it("descreve eventos", () => {
    expect(describeActivity({ entity_type: "companies", action: "insert", changes: { name: "X" } })).toEqual({ title: "Empresa cadastrada", detail: "X" });
    expect(describeActivity({ entity_type: "companies", action: "status_change", changes: { status: { old: "new", new: "client" } } }).detail).toBe("Novo → Cliente");
    expect(describeActivity({ entity_type: "companies", action: "update", changes: { city: {}, website_domain: {}, website: {} } }).detail).toBe("Campos: cidade, site");
    expect(describeActivity({ entity_type: "contacts", action: "archive", changes: {} }).title).toBe("Contato arquivado");
    expect(describeActivity({ entity_type: "deals", action: "insert", changes: {} }).title).toBe("Oportunidade adicionada");
    expect(describeActivity({ entity_type: "audits", action: "insert", changes: { version: 2 } })).toEqual({ title: "Análise de IA realizada", detail: "Versão 2" });
    expect(describeActivity({ entity_type: "lead_scores", action: "insert", changes: { score: 72 } })).toEqual({ title: "Nota do lead calculada", detail: "72/100" });
    expect(describeActivity({ entity_type: "deals", action: "stage_change", changes: { stage: { old: "new_lead", new: "qualified" } } }).detail).toMatch(/^[^_]+ → [^_]+$/);
    expect(describeActivity({ entity_type: "tasks", action: "status_change", changes: { status: { old: "pending", new: "done" } } }).detail).toBe("Pendente → Concluída");
  });
});
