import { afterEach, describe, expect, it } from "vitest";
import { publicUrl } from "@/lib/http/public-url";

const req = (h: Record<string, string> = {}) => ({ url: "http://0.0.0.0:3000/api/google/callback?code=x", headers: new Headers(h) });
afterEach(() => { delete process.env.APP_URL; delete process.env.CRM_DOMAIN; });

describe("URL pública para redirecionamentos", () => {
  it("em produção usa o domínio configurado, nunca o endereço interno do container", () => {
    process.env.CRM_DOMAIN = "crm.vexaflows.com";
    expect(publicUrl("/agenda", req({ host: "0.0.0.0:3000" })).href).toBe("https://crm.vexaflows.com/agenda");
  });
  it("domínio configurado vence cabeçalho forjado", () => {
    process.env.CRM_DOMAIN = "crm.vexaflows.com";
    expect(publicUrl("/agenda", req({ "x-forwarded-host": "site-malicioso.com" })).host).toBe("crm.vexaflows.com");
  });
  it("APP_URL tem prioridade (desenvolvimento local)", () => {
    process.env.APP_URL = "http://localhost:3000";
    process.env.CRM_DOMAIN = "crm.vexaflows.com";
    expect(publicUrl("/agenda", req()).href).toBe("http://localhost:3000/agenda");
  });
  it("sem configuração: usa os cabeçalhos do proxy e ignora 0.0.0.0", () => {
    expect(publicUrl("/agenda", req({ "x-forwarded-host": "crm.exemplo.com", "x-forwarded-proto": "https" })).href).toBe("https://crm.exemplo.com/agenda");
    expect(publicUrl("/agenda", req({ host: "localhost:3000" })).href).toBe("http://localhost:3000/agenda");
    expect(publicUrl("/agenda", req({ host: "0.0.0.0:3000" })).href).toBe("http://0.0.0.0:3000/agenda");
  });
});
