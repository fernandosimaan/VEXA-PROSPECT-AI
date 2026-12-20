import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
// Neste arquivo o "servidor público" é local: libera 127.0.0.1 só para exercitar o cliente HTTP.
vi.mock("@/lib/auditor/parse", async (orig) => ({ ...(await orig<typeof import("@/lib/auditor/parse")>()), isPrivateIp: () => false }));
import { readCompanySite } from "@/lib/auditor/site";

describe("leitura de site com IP fixado (cliente HTTP)", () => {
  let server: Server;
  let base = "";
  beforeAll(async () => {
    server = createServer((req, res) => {
      if (req.url === "/") return res.writeHead(301, { location: "/home" }).end();
      if (req.url === "/home") {
        const html = `<html><head><title>Clínica Teste</title><meta name="viewport" content="width=device-width"></head><body><h1>Bem-vindo</h1><a href="https://wa.me/5561999990000">WhatsApp</a><a href="/contato">Contato</a></body></html>`;
        return res.writeHead(200, { "content-type": "text/html; charset=utf-8", "content-encoding": "gzip" }).end(gzipSync(html));
      }
      if (req.url === "/contato") return res.writeHead(200, { "content-type": "text/html" }).end("<form><input name=nome></form>");
      if (req.url === "/pdf") return res.writeHead(200, { "content-type": "application/pdf" }).end("%PDF");
      res.writeHead(404).end();
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  it("recusa porta fora de 80/443 mesmo com IP liberado", async () => {
    expect((await readCompanySite(`${base}/`)).status).toBe("error");
  });

  // Fluxo completo (redirecionamento, gzip, páginas internas) na porta 80; pulado se a porta não estiver livre.
  it("segue redirecionamento, descompacta gzip e lê páginas internas", async (ctx) => {
    const s80 = createServer((req, res) => server.emit("request", req, res));
    const ok = await new Promise<boolean>((r) => { s80.once("error", () => r(false)); s80.listen(80, "127.0.0.1", () => r(true)); });
    if (!ok) return ctx.skip();
    try {
      const r = await readCompanySite("http://127.0.0.1/");
      expect(r.status).toBe("ok");
      if (r.status !== "ok") return;
      expect(r.finalUrl).toBe("http://127.0.0.1/home");
      expect(r.pages[0].text).toContain("Bem-vindo");
      expect(r.signals.whatsappLink).toBe(true);
      expect(r.signals.form).toBe(true);
      expect(r.pages.length).toBe(2);
    } finally {
      await new Promise<void>((r) => s80.close(() => r()));
    }
  });
});
