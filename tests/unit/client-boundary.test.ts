import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, normalize } from "node:path";
import { describe, expect, it } from "vitest";

// Guarda contra erro em produção: um Server Component que importa uma constante/função comum
// de um arquivo "use client" recebe uma referência de cliente (não o valor) e a página cai.
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(f) ? [p] : [];
  });
}

describe("fronteira servidor/cliente", () => {
  it("nenhum arquivo do servidor importa valores que não sejam componentes de um arquivo 'use client'", () => {
    const files = walk("src");
    const isClient = (f: string) => /^\s*["']use client["']/.test(readFileSync(f, "utf8"));
    const clientMods = new Set(files.filter(isClient).map((f) => "@/" + f.slice(4).replace(/\.tsx?$/, "")));
    const problems: string[] = [];
    for (const f of files.filter((x) => !isClient(x))) {
      for (const m of readFileSync(f, "utf8").matchAll(/import\s+(type\s+)?\{([^}]*)\}\s+from\s+["']([^"']+)["']/g)) {
        if (m[1]) continue;
        let mod = m[3];
        if (mod.startsWith(".")) mod = "@/" + normalize(join(f, "..", mod)).slice(4);
        if (!clientMods.has(mod)) continue;
        const bad = m[2].split(",").map((x) => x.trim()).filter((x) => x && !x.startsWith("type "))
          .map((x) => x.split(/\s+as\s+/)[0]).filter((n) => !/^[A-Z][a-z]/.test(n));
        if (bad.length) problems.push(`${f} importa ${bad.join(", ")} de ${mod}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it("nenhum Server Component usa eventos (onClick, onSubmit…) — só funcionam em arquivos 'use client'", () => {
    const bad = walk("src").filter((f) => f.endsWith(".tsx")).filter((f) => {
      const s = readFileSync(f, "utf8");
      return !/^\s*["']use client["']/.test(s) && /\son[A-Z]\w+=\{/.test(s);
    });
    expect(bad).toEqual([]);
  });

  it("route handlers não montam redirecionamento a partir de request.url (vira 0.0.0.0:3000 atrás do proxy)", () => {
    const bad = walk("src/app").filter((f) => /route\.ts$/.test(f) && /new URL\([^)]*(req|request)\.url/.test(readFileSync(f, "utf8")));
    expect(bad).toEqual([]);
  });
});
