import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => { throw new Error("não usar"); } }));

beforeAll(() => {
  process.env.GOOGLE_OAUTH_CLIENT_ID = "cid.apps.googleusercontent.com";
  process.env.GOOGLE_OAUTH_CLIENT_SECRET = "segredo-de-teste";
  process.env.CRM_DOMAIN = "crm.vexaflows.com";
});

describe("Google Agenda: OAuth e cifra do token", () => {
  it("link de autorização pede acesso offline, só os escopos da agenda e volta para o callback do CRM", async () => {
    const { authUrl } = await import("@/lib/agenda/google");
    const u = new URL(authUrl("ESTADO"));
    expect(u.origin).toBe("https://accounts.google.com");
    expect(u.searchParams.get("redirect_uri")).toBe("https://crm.vexaflows.com/api/google/callback");
    expect(u.searchParams.get("access_type")).toBe("offline");
    expect(u.searchParams.get("prompt")).toBe("consent");
    expect(u.searchParams.get("state")).toBe("ESTADO");
    expect(u.searchParams.get("scope")!.split(" ").sort()).toEqual([
      "email", "https://www.googleapis.com/auth/calendar.events", "https://www.googleapis.com/auth/calendar.freebusy", "openid",
    ]);
  });
  it("token cifrado não contém o texto original, volta igual e é recusado se adulterado", async () => {
    const { seal, unseal } = await import("@/lib/agenda/google");
    const s = seal("1//token-de-renovacao");
    expect(s).not.toContain("token-de-renovacao");
    expect(seal("x")).not.toBe(seal("x")); // IV aleatório
    expect(unseal(s)).toBe("1//token-de-renovacao");
    const parts = s.split(".");
    parts[2] = Buffer.from("outra coisa").toString("base64url");
    expect(() => unseal(parts.join("."))).toThrow();
  });
});
