import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { STAGES, STAGE_LABEL } from "@/lib/crm/pipeline";
import { COMPANY_STATUS_LABEL } from "@/lib/crm/validation";
import type { AssistantTool, ToolArgs } from "@/lib/assistant/rules";
import { FOLLOWUP_DELAYS, addBusinessDays, brasiliaClock, extraQuotaToday, inSendWindow, isDormantNote, limitToday, noSendLabel } from "@/lib/bot/rules";

// Consultas do assistente do CRM (D-101). Só leitura, com o cliente do usuário (RLS vale).
// Não envia telefones nem e-mails para a IA; manda links internos para o usuário abrir.

type Db = SupabaseClient<Database>;
type Row = Record<string, unknown>;

const DAY = 86_400_000;
const norm = (s: unknown) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
const brDateTime = (iso: unknown) => (iso ? new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(String(iso))) : null);
const brDate = (iso: unknown) => (iso ? new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(String(iso))) : null);
const cut = (s: unknown, n: number) => (s == null ? null : String(s).replace(/\s+/g, " ").slice(0, n));
const money = (n: number) => Math.round(n * 100) / 100;
const usd = (n: number) => Math.round(n * 10000) / 10000;
const countBy = (rows: Row[], key: string, label?: Record<string, string>) => {
  const out: Record<string, number> = {};
  for (const r of rows) { const k = String(r[key] ?? "—"); const l = label?.[k] ?? k; out[l] = (out[l] ?? 0) + 1; }
  return out;
};
const link = (id: unknown) => `/empresas/${String(id)}`;

async function companyNames(db: Db, ids: unknown[]): Promise<Map<string, string>> {
  const uniq = [...new Set(ids.filter(Boolean).map(String))].slice(0, 200);
  if (!uniq.length) return new Map();
  const { data } = await db.from("companies").select("id, name").in("id", uniq);
  return new Map((data ?? []).map((c) => [c.id, c.name]));
}

export async function runTool(db: Db, tool: AssistantTool, args: ToolArgs, now = new Date()): Promise<unknown> {
  switch (tool) {
    case "resumo_geral": return resumoGeral(db, now);
    case "buscar_empresas": return buscarEmpresas(db, args);
    case "detalhe_empresa": return detalheEmpresa(db, args, now);
    case "pipeline": return pipeline(db, args);
    case "conversas_bot": return conversasBot(db, args, now);
    case "reunioes": return reunioes(db, args, now);
    case "abordagens": return abordagens(db, args, now);
    case "tarefas": return tarefas(db, args, now);
    case "campanhas": return campanhas(db);
    case "servicos": return servicos(db);
    case "uso_ia": return usoIa(db, args, now);
    case "status_bot": return statusBot(db, args, now);
  }
}

async function resumoGeral(db: Db, now: Date) {
  const weekAgo = new Date(now.getTime() - 7 * DAY).toISOString();
  const weekAhead = new Date(now.getTime() + 7 * DAY).toISOString();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const [companies, deals, tasks, meetings, convs, outreach, ai] = await Promise.all([
    db.from("companies").select("status, lead_score").is("archived_at", null).limit(5000),
    db.from("deals").select("stage, estimated_value").is("archived_at", null).limit(5000),
    db.from("tasks").select("status, due_date").eq("status", "pending").limit(2000),
    db.from("meetings").select("starts_at, status").gte("starts_at", now.toISOString()).lte("starts_at", weekAhead).limit(500),
    db.from("conversations").select("status, interest").limit(5000),
    db.from("outreach_messages").select("status, sent_at").gte("updated_at", weekAgo).limit(5000),
    db.from("ai_logs").select("estimated_cost").gte("created_at", monthStart).limit(10000),
  ]);
  const comp = (companies.data ?? []) as Row[];
  const scores = comp.map((c) => Number(c.lead_score)).filter((n) => Number.isFinite(n) && n > 0);
  const dl = (deals.data ?? []) as Row[];
  const byStage: Record<string, { quantidade: number; valor_estimado: number }> = {};
  for (const d of dl) {
    const k = STAGE_LABEL[d.stage as keyof typeof STAGE_LABEL] ?? String(d.stage);
    byStage[k] ??= { quantidade: 0, valor_estimado: 0 };
    byStage[k].quantidade++; byStage[k].valor_estimado = money(byStage[k].valor_estimado + Number(d.estimated_value ?? 0));
  }
  const pend = (tasks.data ?? []) as Row[];
  return {
    empresas: { total: comp.length, por_situacao: countBy(comp, "status", COMPANY_STATUS_LABEL as Record<string, string>) },
    leads_por_nota: { "70+": scores.filter((s) => s >= 70).length, "50–69": scores.filter((s) => s >= 50 && s < 70).length, "abaixo de 50": scores.filter((s) => s < 50).length, sem_nota: comp.length - scores.length },
    oportunidades_por_etapa: byStage,
    tarefas_pendentes: { total: pend.length, atrasadas: pend.filter((t) => t.due_date && new Date(String(t.due_date)) < now).length },
    reunioes_proximos_7_dias: (meetings.data ?? []).filter((m) => m.status !== "cancelled").length,
    conversas_bot: { por_situacao: countBy((convs.data ?? []) as Row[], "status"), por_interesse: countBy((convs.data ?? []) as Row[], "interest") },
    abordagens_ultimos_7_dias: countBy((outreach.data ?? []) as Row[], "status"),
    custo_ia_mes_usd: usd(((ai.data ?? []) as Row[]).reduce((t, r) => t + Number(r.estimated_cost ?? 0), 0)),
  };
}

async function buscarEmpresas(db: Db, a: ToolArgs) {
  const { data } = await db.from("companies").select("id, name, segment, city, state, lead_score, status, website, do_not_contact, updated_at")
    .is("archived_at", null).order("lead_score", { ascending: false, nullsFirst: false }).limit(2000);
  let rows = (data ?? []) as Row[];
  if (a.texto) rows = rows.filter((c) => norm(c.name).includes(norm(a.texto)));
  if (a.cidade) rows = rows.filter((c) => norm(c.city).includes(norm(a.cidade)));
  if (a.segmento) rows = rows.filter((c) => norm(c.segment).includes(norm(a.segmento)));
  if (a.status) rows = rows.filter((c) => norm(c.status) === norm(a.status));
  if (a.nota_min != null) rows = rows.filter((c) => Number(c.lead_score ?? 0) >= a.nota_min!);
  const ids = rows.slice(0, a.limite ?? 15).map((c) => c.id);
  const [{ data: deals }, { data: sent }] = ids.length
    ? await Promise.all([
      db.from("deals").select("company_id, stage").in("company_id", ids as string[]).is("archived_at", null),
      db.from("outreach_messages").select("company_id").in("company_id", ids as string[]).eq("status", "sent"),
    ])
    : [{ data: [] }, { data: [] }];
  const stage = new Map((deals ?? []).map((d) => [d.company_id, STAGE_LABEL[d.stage as keyof typeof STAGE_LABEL] ?? d.stage]));
  const contacted = new Set((sent ?? []).map((s) => s.company_id));
  return {
    total_encontradas: rows.length,
    empresas: rows.slice(0, a.limite ?? 15).map((c) => ({
      nome: c.name, segmento: c.segment, cidade: c.city, nota_lead: c.lead_score, situacao: COMPANY_STATUS_LABEL[c.status as keyof typeof COMPANY_STATUS_LABEL] ?? c.status,
      etapa: stage.get(String(c.id)) ?? null, ja_abordada: contacted.has(String(c.id)), tem_site: Boolean(c.website), nao_contatar: c.do_not_contact, link: link(c.id),
    })),
  };
}

async function detalheEmpresa(db: Db, a: ToolArgs, now: Date) {
  const q = norm(a.nome ?? a.texto);
  if (!q) return { erro: "Informe o nome da empresa." };
  const { data: all } = await db.from("companies").select("id, name, segment, city, state, lead_score, status, website, do_not_contact, notes, source, created_at").is("archived_at", null).limit(3000);
  const matches = ((all ?? []) as Row[]).filter((c) => norm(c.name).includes(q));
  if (!matches.length) return { erro: `Nenhuma empresa com "${a.nome ?? a.texto}" no nome.` };
  const c = matches.sort((x, y) => norm(x.name).length - norm(y.name).length)[0];
  const id = String(c.id);
  const [audit, deals, conv, outreach, meetings, tasks, inter] = await Promise.all([
    db.from("audits").select("version, summary, confidence, site_score, site_issues, created_at, recommended:services!audits_recommended_service_id_fkey(name)").eq("company_id", id).order("version", { ascending: false }).limit(1).maybeSingle(),
    db.from("deals").select("stage, estimated_value, proposal_value, expected_close_date, lost_reason, updated_at").eq("company_id", id).is("archived_at", null),
    db.from("conversations").select("status, interest, summary, discovery, handoff_reason, resume_at, last_inbound_at, last_outbound_at").eq("company_id", id).order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("outreach_messages").select("channel, status, sent_via, sent_at, created_at, content").eq("company_id", id).order("created_at", { ascending: false }).limit(3),
    db.from("meetings").select("title, starts_at, status").eq("company_id", id).order("starts_at", { ascending: false }).limit(3),
    db.from("tasks").select("title, due_date, status, priority").eq("company_id", id).eq("status", "pending").limit(5),
    db.from("interactions").select("type, channel, direction, content, created_at").eq("company_id", id).order("created_at", { ascending: false }).limit(6),
  ]);
  const au = audit.data as Row | null;
  const cv = conv.data as Row | null;
  return {
    outras_com_nome_parecido: matches.slice(1, 5).map((m) => ({ nome: m.name, link: link(m.id) })),
    empresa: {
      nome: c.name, segmento: c.segment, cidade: c.city, uf: c.state, nota_lead: c.lead_score, situacao: COMPANY_STATUS_LABEL[c.status as keyof typeof COMPANY_STATUS_LABEL] ?? c.status,
      site: c.website, nao_contatar: c.do_not_contact, origem: c.source, cadastrada_em: brDate(c.created_at), observacoes: cut(c.notes, 300), link: link(id),
    },
    analise: au ? { versao: au.version, resumo: cut(au.summary, 600), confianca: au.confidence, nota_site: au.site_score, pontos_site: au.site_issues, servico_recomendado: (au.recommended as { name?: string } | null)?.name ?? null, feita_em: brDate(au.created_at) } : null,
    oportunidades: ((deals.data ?? []) as Row[]).map((d) => ({ etapa: STAGE_LABEL[d.stage as keyof typeof STAGE_LABEL] ?? d.stage, valor_estimado: d.estimated_value, valor_proposta: d.proposal_value, previsao_fechamento: brDate(d.expected_close_date), motivo_perda: d.lost_reason, atualizada_em: brDate(d.updated_at) })),
    conversa_bot: cv ? { situacao: cv.status, interesse: cv.interest, resumo: cut(cv.summary, 400), o_que_contou: cv.discovery, motivo_humano: cv.handoff_reason, retomada_em: brDateTime(cv.resume_at), ultima_do_cliente: brDateTime(cv.last_inbound_at), ultima_nossa: brDateTime(cv.last_outbound_at) } : null,
    abordagens: ((outreach.data ?? []) as Row[]).map((o) => ({ canal: o.channel, situacao: o.status, enviada_por: o.sent_via, enviada_em: brDateTime(o.sent_at), texto: cut(o.content, 300) })),
    reunioes: ((meetings.data ?? []) as Row[]).map((m) => ({ titulo: m.title, quando: brDateTime(m.starts_at), situacao: m.status, ja_passou: new Date(String(m.starts_at)) < now })),
    tarefas_pendentes: ((tasks.data ?? []) as Row[]).map((t) => ({ titulo: t.title, prazo: brDate(t.due_date), prioridade: t.priority })),
    ultimas_interacoes: ((inter.data ?? []) as Row[]).map((i) => ({ tipo: i.type, canal: i.channel, direcao: i.direction, quando: brDateTime(i.created_at), texto: cut(i.content, 200) })),
  };
}

async function pipeline(db: Db, a: ToolArgs) {
  const { data } = await db.from("deals").select("company_id, stage, estimated_value, proposal_value, expected_close_date, updated_at").is("archived_at", null).limit(5000);
  let rows = (data ?? []) as Row[];
  const resumo = STAGES.map((s) => {
    const r = rows.filter((d) => d.stage === s.id);
    return { etapa: s.label, quantidade: r.length, valor_estimado: money(r.reduce((t, d) => t + Number(d.estimated_value ?? 0), 0)) };
  }).filter((s) => s.quantidade > 0);
  const etapa = a.etapa ? STAGES.find((s) => s.id === a.etapa || norm(s.label) === norm(a.etapa)) : undefined;
  if (etapa) rows = rows.filter((d) => d.stage === etapa.id);
  const top = rows.filter((d) => d.stage !== "lost").sort((x, y) => Number(y.estimated_value ?? 0) - Number(x.estimated_value ?? 0)).slice(0, 15);
  const names = await companyNames(db, top.map((d) => d.company_id));
  return {
    por_etapa: resumo,
    total_em_aberto: money(((data ?? []) as Row[]).filter((d) => !["won", "lost"].includes(String(d.stage))).reduce((t, d) => t + Number(d.estimated_value ?? 0), 0)),
    filtro_etapa: etapa?.label ?? null,
    maiores: top.map((d) => ({ empresa: names.get(String(d.company_id)) ?? "—", etapa: STAGE_LABEL[d.stage as keyof typeof STAGE_LABEL] ?? d.stage, valor_estimado: d.estimated_value, valor_proposta: d.proposal_value, previsao: brDate(d.expected_close_date), atualizada_em: brDate(d.updated_at), link: link(d.company_id) })),
  };
}

async function conversasBot(db: Db, a: ToolArgs, now: Date) {
  const since = new Date(now.getTime() - (a.dias ?? 7) * DAY).toISOString();
  let q = db.from("conversations").select("id, company_id, status, interest, summary, handoff_reason, resume_at, last_inbound_at, last_outbound_at, updated_at").gte("updated_at", since);
  if (a.status) q = q.eq("status", a.status);
  const { data } = await q.order("updated_at", { ascending: false }).limit(500);
  const rows = (data ?? []) as Row[];
  const names = await companyNames(db, rows.slice(0, 15).map((c) => c.company_id));
  return {
    periodo_dias: a.dias ?? 7,
    total: rows.length,
    por_situacao: countBy(rows, "status"),
    por_interesse: countBy(rows, "interest"),
    cliente_respondeu: rows.filter((c) => c.last_inbound_at).length,
    recentes: rows.slice(0, 15).map((c) => ({ empresa: names.get(String(c.company_id)) ?? "(sem empresa)", situacao: c.status, interesse: c.interest, resumo: cut(c.summary, 220), motivo_humano: c.handoff_reason, retomada_em: brDate(c.resume_at), atualizada_em: brDateTime(c.updated_at), link: c.id ? `/bot/${String(c.id)}` : null })),
  };
}

async function reunioes(db: Db, a: ToolArgs, now: Date) {
  const past = norm(a.status) === "passadas";
  const days = a.dias ?? 7;
  const from = past ? new Date(now.getTime() - days * DAY) : now;
  const to = past ? now : new Date(now.getTime() + days * DAY);
  const { data } = await db.from("meetings").select("company_id, title, starts_at, status, source").gte("starts_at", from.toISOString()).lte("starts_at", to.toISOString()).order("starts_at").limit(100);
  const rows = (data ?? []) as Row[];
  const names = await companyNames(db, rows.map((m) => m.company_id));
  return {
    periodo: past ? `últimos ${days} dias` : `próximos ${days} dias`,
    total: rows.length,
    reunioes: rows.map((m) => ({ quando: brDateTime(m.starts_at), empresa: names.get(String(m.company_id)) ?? null, titulo: m.title, situacao: m.status, origem: m.source, link: m.company_id ? link(m.company_id) : "/agenda" })),
  };
}

async function abordagens(db: Db, a: ToolArgs, now: Date) {
  const days = a.dias ?? 7;
  const since = new Date(now.getTime() - days * DAY).toISOString();
  const { data } = await db.from("outreach_messages").select("company_id, channel, status, sent_via, sent_at, created_at").gte("created_at", since).limit(5000);
  const rows = (data ?? []) as Row[];
  const sent = rows.filter((o) => o.status === "sent");
  const ids = [...new Set(sent.map((o) => String(o.company_id)))];
  const { data: convs } = ids.length ? await db.from("conversations").select("company_id, last_inbound_at").in("company_id", ids) : { data: [] };
  const replied = new Set((convs ?? []).filter((c) => c.last_inbound_at).map((c) => c.company_id));
  return {
    periodo_dias: days,
    criadas: rows.length,
    por_situacao: countBy(rows, "status"),
    por_canal: countBy(rows, "channel"),
    enviadas: sent.length,
    enviadas_por: countBy(sent, "sent_via"),
    empresas_que_responderam_no_whatsapp: replied.size,
    taxa_resposta_pct: ids.length ? Math.round((replied.size / ids.length) * 1000) / 10 : null,
  };
}

async function tarefas(db: Db, a: ToolArgs, now: Date) {
  let q = db.from("tasks").select("company_id, title, due_date, status, priority, created_at");
  if (norm(a.status) !== "todas") q = q.eq("status", "pending");
  const { data } = await q.order("due_date", { ascending: true, nullsFirst: false }).limit(300);
  const rows = (data ?? []) as Row[];
  const names = await companyNames(db, rows.slice(0, 25).map((t) => t.company_id));
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now);
  const day = (iso: unknown) => (iso ? new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(String(iso))) : null);
  return {
    total: rows.length,
    atrasadas: rows.filter((t) => t.status === "pending" && day(t.due_date) && day(t.due_date)! < today).length,
    para_hoje: rows.filter((t) => t.status === "pending" && day(t.due_date) === today).length,
    tarefas: rows.slice(0, 25).map((t) => ({ titulo: t.title, prazo: brDate(t.due_date), prioridade: t.priority, situacao: t.status, empresa: names.get(String(t.company_id)) ?? null, link: t.company_id ? link(t.company_id) : "/tarefas" })),
  };
}

async function campanhas(db: Db) {
  const { data } = await db.from("campaigns").select("name, status, segment, location, target_quantity, daily_limit, last_run_at, last_run_summary").order("created_at", { ascending: false }).limit(20);
  return { campanhas: ((data ?? []) as Row[]).map((c) => ({ nome: c.name, situacao: c.status, segmento: c.segment, local: c.location, meta: c.target_quantity, limite_diario: c.daily_limit, ultima_execucao: brDateTime(c.last_run_at), resumo_ultima: c.last_run_summary })) };
}

async function servicos(db: Db) {
  const { data } = await db.from("services").select("name, description, price_min, price_max, monthly_min, monthly_max, active").eq("active", true).order("name");
  return { servicos: ((data ?? []) as Row[]).map((s) => ({ nome: s.name, descricao: cut(s.description, 220), implantacao: [s.price_min, s.price_max], mensal: [s.monthly_min, s.monthly_max] })) };
}

async function usoIa(db: Db, a: ToolArgs, now: Date) {
  const days = a.dias ?? 30;
  const { data, error } = await db.from("ai_logs").select("task_type, provider, estimated_cost, status").gte("created_at", new Date(now.getTime() - days * DAY).toISOString()).limit(20000);
  if (error) return { erro: "Sem permissão para ver o uso de IA (só administradores)." };
  const rows = (data ?? []) as Row[];
  const byTask: Record<string, { chamadas: number; custo_usd: number; erros: number }> = {};
  for (const r of rows) {
    const k = String(r.task_type);
    byTask[k] ??= { chamadas: 0, custo_usd: 0, erros: 0 };
    byTask[k].chamadas++; byTask[k].custo_usd = usd(byTask[k].custo_usd + Number(r.estimated_cost ?? 0)); if (r.status === "error") byTask[k].erros++;
  }
  return { periodo_dias: days, total_usd: usd(rows.reduce((t, r) => t + Number(r.estimated_cost ?? 0), 0)), por_tarefa: byTask };
}

const WEEKDAY = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const dayKey = (d: Date) => brasiliaClock(d).date;

/** Próximo momento (em passos de 15 min, até 15 dias) em que os envios automáticos podem sair. */
function nextSendWindow(now: Date): Date | null {
  const step = 15 * 60_000;
  let t = Math.ceil(now.getTime() / step) * step;
  for (let i = 0; i < 15 * 96; i++, t += step) if (inSendWindow(new Date(t))) return new Date(t);
  return null;
}

async function statusBot(db: Db, a: ToolArgs, now: Date) {
  const days = Math.min(a.dias ?? 7, 30);
  const [{ data: s }, { data: convs }, { data: meetings }] = await Promise.all([
    db.from("bot_settings").select("replies_enabled, outreach_enabled, paused_reason, paused_at, daily_limit, warmup_started_on, extra_quota, extra_quota_on, min_score, human_pause_hours").eq("id", true).maybeSingle(),
    db.from("conversations").select("status, last_inbound_at, last_outbound_at, followup_count, resume_at, resume_note").eq("status", "bot").limit(5000),
    db.from("meetings").select("starts_at").eq("status", "scheduled").gte("starts_at", now.toISOString()).lte("starts_at", new Date(now.getTime() + days * DAY).toISOString()).limit(500),
  ]);
  const today = dayKey(now);
  // previsão por dia: retomadas normais (dias úteis) e contatos agendados (retomada combinada, pós-"não", 1 mês depois)
  const forecast: Record<string, { retomadas: number; contatos_agendados: number; reunioes: number }> = {};
  const bump = (d: Date, k: "retomadas" | "contatos_agendados" | "reunioes") => { const key = dayKey(d); (forecast[key] ??= { retomadas: 0, contatos_agendados: 0, reunioes: 0 })[k]++; };
  for (const c of (convs ?? []) as Row[]) {
    if (c.resume_at) { bump(new Date(String(c.resume_at)), "contatos_agendados"); continue; }
    const out = c.last_outbound_at ? Date.parse(String(c.last_outbound_at)) : NaN;
    const inb = c.last_inbound_at ? Date.parse(String(c.last_inbound_at)) : NaN;
    if (!Number.isFinite(out) || (Number.isFinite(inb) && inb >= out) || isDormantNote(c.resume_note as string | null)) continue;
    const delays = Number.isFinite(inb) ? FOLLOWUP_DELAYS.engaged : FOLLOWUP_DELAYS.cold;
    const done = Number(c.followup_count ?? 0);
    if (done >= delays.length) continue;
    let due = addBusinessDays(new Date(out), delays[done]);
    if (due < now) due = now;
    if (!inSendWindow(due)) due = nextSendWindow(due) ?? due;
    bump(due, "retomadas");
  }
  for (const m of (meetings ?? []) as Row[]) bump(new Date(String(m.starts_at)), "reunioes");

  const proximos = Array.from({ length: days + 1 }, (_, i) => {
    const d = new Date(now.getTime() + i * DAY);
    const { date, weekday } = brasiliaClock(d);
    const feriado = noSendLabel(date);
    const envia = weekday >= 1 && weekday <= 5 && !feriado;
    return {
      data: date.split("-").reverse().join("/"), dia: i === 0 ? `hoje (${WEEKDAY[weekday]})` : i === 1 ? `amanhã (${WEEKDAY[weekday]})` : WEEKDAY[weekday],
      envios_automaticos: envia, motivo_sem_envio: envia ? null : feriado ?? "fim de semana",
      previsto: forecast[date] ?? { retomadas: 0, contatos_agendados: 0, reunioes: 0 },
    };
  });
  const st = s as Row | null;
  const next = nextSendWindow(now);
  return {
    bot_responde_conversas: Boolean(st?.replies_enabled),
    primeira_mensagem_automatica: Boolean(st?.outreach_enabled),
    envios_pausados: st?.paused_reason ? { motivo: st.paused_reason, desde: brDateTime(st.paused_at) } : null,
    regra: "Responde quem escreve a qualquer hora (se ligado). Envios automáticos (primeiro contato e retomadas): dias úteis, 9h–12h e 13h–18h (Brasília), sem feriados nacionais/DF e sem as vésperas de Natal e Ano-Novo. Lembretes de reunião saem sempre.",
    agora_na_janela_de_envio: inSendWindow(now),
    proximo_envio_automatico_possivel: brDateTime(next),
    cota_primeiros_contatos_hoje: st ? { limite: limitToday(st as never, today), extra_hoje: extraQuotaToday(st as never, today), nota_minima: st.min_score } : null,
    pausa_quando_a_equipe_responde_horas: st?.human_pause_hours ?? null,
    proximos_dias: proximos,
    observacao: "\"previsto\" é estimativa: retomadas só saem se o cliente continuar sem responder, e primeiros contatos dependem de leads com nota e da cota.",
  };
}
