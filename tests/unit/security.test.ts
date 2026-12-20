import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { isPrivateIp } from "@/lib/auditor/parse";
import { makeSafeLookup, readCompanySite } from "@/lib/auditor/site";

describe("isPrivateIp (bloqueio de endereços internos)", () => {
  it.each([
    "127.0.0.1", "10.1.2.3", "172.20.0.5", "192.168.0.10", "169.254.169.254", "100.64.0.1", "0.0.0.0",
    "198.18.0.1", "192.0.2.10", "224.0.0.1", "::1", "::", "fd00::1", "fe80::1", "fe90::1", "ff02::1",
    "::ffff:127.0.0.1", "::ffff:7f00:1", "64:ff9b::10.0.0.1", "[::1]", "2001:db8::1",
  ])("bloqueia %s", (ip) => expect(isPrivateIp(ip)).toBe(true));

  it.each(["8.8.8.8", "142.250.79.36", "200.147.67.142", "2804:14c::1", "2606:4700::6810:84e5"])(
    "permite %s", (ip) => expect(isPrivateIp(ip)).toBe(false));
});

type Resolver = Parameters<typeof makeSafeLookup>[0];
const fakeResolver = (addrs: { address: string; family: number }[]): Resolver =>
  ((_h: string, _o: unknown, cb: (e: null, a: typeof addrs) => void) => cb(null, addrs)) as unknown as Resolver;

function lookupWith(addrs: { address: string; family: number }[], all = false) {
  return new Promise<{ err: NodeJS.ErrnoException | null; address: unknown }>((resolve) =>
    makeSafeLookup(fakeResolver(addrs))("site.exemplo", { all }, (err, address) => resolve({ err, address })));
}

describe("makeSafeLookup (IP verificado na hora da conexão)", () => {
  it("deixa conectar quando o nome aponta para IP público", async () => {
    const r = await lookupWith([{ address: "142.250.79.36", family: 4 }]);
    expect(r.err).toBeNull();
    expect(r.address).toBe("142.250.79.36");
  });

  it("recusa quando o nome aponta para IP interno (DNS rebinding)", async () => {
    const r = await lookupWith([{ address: "127.0.0.1", family: 4 }]);
    expect(r.err?.code).toBe("EBLOCKED");
  });

  it("recusa se QUALQUER endereço da resposta for interno", async () => {
    const r = await lookupWith([{ address: "142.250.79.36", family: 4 }, { address: "10.0.0.5", family: 4 }], true);
    expect(r.err?.code).toBe("EBLOCKED");
  });
});

describe("readCompanySite não acessa a rede interna (site enviado por cliente no WhatsApp)", () => {
  let server: Server;
  let port = 0;
  let hits = 0;
  beforeAll(async () => {
    server = createServer((_req, res) => { hits++; res.writeHead(200, { "content-type": "text/html" }).end("<title>interno</title>"); });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  it.each([
    () => `http://127.0.0.1:${port}/`,
    () => `http://localhost:${port}/`,
    () => "http://127.0.0.1/",
    () => "http://[::ffff:127.0.0.1]/",
    () => "http://169.254.169.254/latest/meta-data/",
    () => "http://usuario:senha@exemplo.com.br/",
    () => "http://painel.internal/",
  ])("recusa %#", async (url) => {
    const r = await readCompanySite(url());
    expect(r.status).toBe("error");
    expect(hits).toBe(0);
  });
});
