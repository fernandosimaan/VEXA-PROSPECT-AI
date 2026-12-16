import { describe, expect, it } from "vitest";
import { fieldErrors, newPasswordSchema, profileSchema, safeNextPath, signInSchema } from "@/lib/auth/validation";

describe("safeNextPath (redirecionamento aberto)", () => {
  it.each([
    ["/empresas", "/empresas"],
    ["/pipeline?x=1", "/pipeline?x=1"],
    ["https://evil.com", "/"],
    ["//evil.com", "/"],
    ["/\\evil.com", "/"],
    ["/ok\\path", "/"],
    ["javascript:alert(1)", "/"],
    ["/login", "/"],
    ["/auth/confirm", "/"],
    ["/x\n", "/"],
    ["", "/"],
    [undefined, "/"],
    [123, "/"],
    ["/" + "a".repeat(600), "/"],
  ])("%s → %s", (input, expected) => {
    expect(safeNextPath(input)).toBe(expected);
  });
});

describe("signInSchema", () => {
  it("normaliza e-mail", () => {
    expect(signInSchema.parse({ email: "  Fulano@Vexa.COM ", password: "x" }).email).toBe("fulano@vexa.com");
  });
  it("rejeita e-mail inválido e senha vazia", () => {
    const r = signInSchema.safeParse({ email: "nao-e-email", password: "" });
    expect(r.success).toBe(false);
    if (!r.success) expect(Object.keys(fieldErrors(r.error)).sort()).toEqual(["email", "password"]);
  });
});

describe("newPasswordSchema", () => {
  it("exige mínimo de 8 caracteres", () => {
    expect(newPasswordSchema.safeParse({ password: "1234567", confirm: "1234567" }).success).toBe(false);
  });
  it("exige confirmação igual", () => {
    const r = newPasswordSchema.safeParse({ password: "senhaforte123", confirm: "outra-senha" });
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrors(r.error).confirm).toBe("As senhas não conferem.");
  });
  it("aceita senha válida", () => {
    expect(newPasswordSchema.safeParse({ password: "senhaforte123", confirm: "senhaforte123" }).success).toBe(true);
  });
  it("limita a 72 caracteres (bcrypt)", () => {
    const p = "a".repeat(73);
    expect(newPasswordSchema.safeParse({ password: p, confirm: p }).success).toBe(false);
  });
});

describe("profileSchema", () => {
  it("apara e valida nome", () => {
    expect(profileSchema.parse({ fullName: "  Fernando Simão " }).fullName).toBe("Fernando Simão");
    expect(profileSchema.safeParse({ fullName: " a " }).success).toBe(false);
  });
});
