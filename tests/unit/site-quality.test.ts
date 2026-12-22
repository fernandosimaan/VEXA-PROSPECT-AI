import { describe, expect, it } from "vitest";
import { siteQuality, siteQualityLine, SITE_WEAK_BELOW } from "@/lib/auditor/site-quality";
import { copyrightYear, type SiteSignals } from "@/lib/auditor/parse";
import { siteBlock } from "@/lib/sdr/sdr";
import { analysisExtras, botSystemPrompt } from "@/lib/bot/rules";

const NOW = new Date("2026-12-22T12:00:00Z");
const good: SiteSignals = { title: "Clínica X", description: "desc", whatsappLink: true, form: true, instagramLink: null, emails: [], chatWidget: false, analytics: true, booking: false, viewport: true, h1: "Bem-vindo", images: 10, imagesNoAlt: 1, copyrightYear: 2026 };
const ok = (signals: SiteSignals, extra: { https?: boolean; loadMs?: number } = {}) => ({ status: "ok" as const, https: extra.https ?? true, signals, loadMs: extra.loadMs ?? 1200 });

describe("nota do site (D-093)", () => {
  it("site completo tira 100 e está em bom nível", () => {
    const q = siteQuality(ok(good), NOW)!;
    expect(q.score).toBe(100);
    expect(q.weak).toBe(false);
    expect(q.criteria.reduce((t, c) => t + c.max, 0)).toBe(100);
  });
  it("site antigo: sem celular, lento, sem WhatsApp, sem HTTPS, © 2018 → deixando a desejar, com pontos", () => {
    const q = siteQuality(ok({ ...good, viewport: false, whatsappLink: false, copyrightYear: 2018 }, { https: false, loadMs: 5200 }), NOW)!;
    expect(q.score).toBe(100 - 20 - 15 - 15 - 10 - 10);
    expect(q.weak).toBe(true);
    expect(q.issues[0]).toContain("© 2018");
    expect(q.issues.join(" | ")).toMatch(/celular.*5\.2 s.*WhatsApp.*cadeado/);
  });
  it("limiar: 60 é bom nível, 55 deixa a desejar", () => {
    expect(SITE_WEAK_BELOW).toBe(60);
    expect(siteQuality(ok({ ...good, viewport: false, whatsappLink: false, h1: null }), NOW)!.score).toBe(60);
    expect(siteQuality(ok({ ...good, viewport: false, whatsappLink: false, h1: null, analytics: false }), NOW)!.weak).toBe(true);
  });
  it("sem site próprio não tem nota; site fora do ar tira 0", () => {
    expect(siteQuality({ status: "no_site", reason: "-" })).toBeNull();
    expect(siteQuality({ status: "not_own_site", reason: "-" })).toBeNull();
    expect(siteQuality({ status: "error", reason: "-" })!.score).toBe(0);
  });
  it("ano do rodapé", () => {
    expect(copyrightYear("<footer>© 2015 - 2019 Empresa</footer>")).toBe(2019);
    expect(copyrightYear("Copyright 2024 &copy; 2025")).toBe(2025);
    expect(copyrightYear("<p>sem ano</p>")).toBeNull();
  });
  it("linha para a IA, bloco do SDR e contexto do bot", () => {
    expect(siteQualityLine({ score: 45, issues: ["a", "b"] })).toBe("Nota do site (critérios Vexa): 45/100 — DEIXANDO A DESEJAR. Pontos a melhorar: a; b.");
    expect(siteQualityLine({ score: 80, issues: ["a"] })).toBe("Nota do site (critérios Vexa): 80/100 — em bom nível.");
    const weak = siteBlock({ site_score: 45, site_issues: ["não está adaptado para celular"] }).join("\n");
    expect(weak).toContain("DEIXANDO A DESEJAR");
    expect(weak).toContain("- não está adaptado para celular");
    expect(weak).toContain("1 elogio sincero");
    expect(weak).toContain("demo de como o site deles ficaria");
    expect(siteBlock({ site_score: 85, site_issues: [] }).join()).toContain("NÃO critique o site");
    expect(siteBlock({ site_score: null })).toEqual([]);
    expect(botSystemPrompt({ catalog: "-", company: "X", objectionsLeft: 2, offered: [], meeting: null, meetingMinutes: 30 })).toContain("NOTA DO SITE");
    expect(analysisExtras({ site_score: 40, site_issues: ["sem botão de WhatsApp"] })).toContain("40/100 — DEIXANDO A DESEJAR. Pontos a melhorar: sem botão de WhatsApp.");
  });
});
