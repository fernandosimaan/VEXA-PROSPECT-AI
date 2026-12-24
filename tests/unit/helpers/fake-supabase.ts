// Supabase em memória, só com o que o motor do bot usa (select/insert/update/delete + filtros eq/in/is/not/gte/lte).
// Serve para testar regras de negócio sem rede. Unicidade: conversations.phone e conversation_messages.external_id.
import { randomUUID } from "node:crypto";

type Row = Record<string, unknown>;
type Filter = (r: Row) => boolean;

const DEFAULTS: Record<string, () => Row> = {
  conversations: () => ({ status: "bot", company_id: null, summary: null, interest: null, handoff_reason: null, last_inbound_at: null, last_outbound_at: null }),
  conversation_messages: () => ({ kind: "text", processed: false, sent_by: "bot", external_id: null, ai_log_id: null }),
  outreach_messages: () => ({ status: "draft", auto_approved: false, rejected_reason: null, sent_at: null, service_id: null }),
  deals: () => ({ stage: "new_lead", archived_at: null }),
  companies: () => ({ archived_at: null, do_not_contact: false, lead_score: null, scored_at: null }),
  tasks: () => ({ status: "pending" }),
};
const UNIQUE: Record<string, string[]> = { conversations: ["phone"], conversation_messages: ["external_id"] };

export function fakeSupabase(seed: Record<string, Row[]> = {}) {
  const tables: Record<string, Row[]> = {};
  let clock = Date.parse("2026-12-18T13:00:00Z");
  const now = () => new Date(clock++).toISOString();
  for (const [t, rows] of Object.entries(seed)) tables[t] = rows.map((r) => ({ id: randomUUID(), created_at: now(), updated_at: now(), ...(DEFAULTS[t]?.() ?? {}), ...r }));
  const T = (t: string) => (tables[t] ??= []);

  function builder(table: string) {
    let op: "select" | "insert" | "update" | "delete" = "select";
    let payload: Row | Row[] | null = null;
    const filters: Filter[] = [];
    let order: { col: string; asc: boolean }[] = [];
    let lim = Infinity;
    let off = 0;
    let mode: "many" | "single" | "maybe" = "many";
    let count = false; let head = false; let returning = false;

    const exec = () => {
      let error: { code: string; message: string } | null = null;
      let rows: Row[] = [];
      const match = (r: Row) => filters.every((f) => f(r));
      if (op === "insert") {
        const list: Row[] = (Array.isArray(payload) ? payload : [payload!]).map((p) => ({ id: randomUUID(), created_at: now(), updated_at: now(), ...(DEFAULTS[table]?.() ?? {}), ...p }));
        for (const r of list) {
          for (const col of UNIQUE[table] ?? []) if (r[col] != null && T(table).some((x) => x[col] === r[col])) error = { code: "23505", message: `duplicate ${col}` };
        }
        if (!error) { T(table).push(...list); rows = list; }
      } else if (op === "update") {
        rows = T(table).filter(match);
        for (const r of rows) Object.assign(r, payload, { updated_at: now() });
      } else if (op === "delete") {
        rows = T(table).filter(match);
        tables[table] = T(table).filter((r) => !rows.includes(r));
      } else {
        rows = T(table).filter(match);
        for (const o of [...order].reverse()) rows = [...rows].sort((a, b) => {
          const x = a[o.col] as string | number | null, y = b[o.col] as string | number | null;
          if (x === y) return 0; if (x == null) return 1; if (y == null) return -1;
          return (x < y ? -1 : 1) * (o.asc ? 1 : -1);
        });
        rows = rows.slice(off, off + lim);
      }
      if (error) return { data: null, error, count: null };
      const out = rows.map((r) => ({ ...r }));
      if (count && head) return { data: null, error: null, count: out.length };
      if (op !== "select" && !returning) return { data: null, error: null, count: null };
      if (mode === "single") return out.length === 1 ? { data: out[0], error: null } : { data: null, error: { code: "PGRST116", message: "not single" } };
      if (mode === "maybe") return { data: out[0] ?? null, error: null };
      return { data: out, error: null, count: count ? out.length : null };
    };

    const b = {
      select(_cols?: string, opts?: { count?: string; head?: boolean }) { if (op !== "select") returning = true; if (opts?.count) count = true; if (opts?.head) head = true; return b; },
      insert(p: Row | Row[]) { op = "insert"; payload = p; return b; },
      update(p: Row) { op = "update"; payload = p; return b; },
      delete() { op = "delete"; return b; },
      eq(c: string, v: unknown) { filters.push((r) => r[c] === v); return b; },
      in(c: string, v: unknown[]) { filters.push((r) => v.includes(r[c])); return b; },
      is(c: string, v: null) { filters.push((r) => (r[c] ?? null) === v); return b; },
      not(c: string, op: "in" | "is", v: string | null) {
        if (op === "is") { filters.push((r) => (r[c] ?? null) !== v); return b; }
        const list = String(v).replace(/[()]/g, "").split(","); filters.push((r) => !list.includes(String(r[c]))); return b;
      },
      gte(c: string, v: unknown) { filters.push((r) => r[c] != null && (r[c] as string) >= (v as string)); return b; },
      lte(c: string, v: unknown) { filters.push((r) => r[c] != null && (r[c] as string) <= (v as string)); return b; },
      order(c: string, o?: { ascending?: boolean }) { order.push({ col: c, asc: o?.ascending ?? true }); return b; },
      limit(n: number) { lim = n; return b; },
      range(from: number, to: number) { off = from; lim = to - from + 1; return b; },
      single() { mode = "single"; return b; },
      maybeSingle() { mode = "maybe"; return b; },
      then(res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) { try { return Promise.resolve(exec()).then(res, rej); } catch (e) { return Promise.reject(e).then(res, rej); } },
    };
    void order; order = [];
    return b;
  }

  return { client: { from: builder } as unknown, tables, rows: (t: string) => T(t) };
}
