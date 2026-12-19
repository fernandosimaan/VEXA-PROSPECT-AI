"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getActionUser } from "@/lib/auth/user";
import { fieldErrors, type FormState } from "@/lib/auth/validation";
import { uuidSchema } from "@/lib/crm/validation";
import { atBrasilia, parseRanges, WEEKDAYS } from "@/lib/agenda/slots";
import { bookMeeting, cancelMeeting } from "@/lib/agenda/service";
import { disconnectGoogle } from "@/lib/agenda/google";

const done = () => revalidatePath("/agenda");
const int = (min: number, max: number, msg: string) => z.coerce.number().int().min(min, msg).max(max, msg);

const rulesSchema = z.object({
  meeting_minutes: int(15, 120, "Entre 15 e 120."),
  buffer_minutes: int(0, 60, "Entre 0 e 60."),
  min_notice_hours: int(0, 72, "Entre 0 e 72."),
  horizon_days: int(1, 60, "Entre 1 e 60."),
});

export async function saveAgendaRulesAction(_p: FormState, fd: FormData): Promise<FormState> {
  const user = await getActionUser();
  if (!user) return { message: "Sua sessão expirou. Entre novamente." };
  if (user.role !== "admin") return { message: "Somente administradores alteram as regras." };
  const values = Object.fromEntries(["meeting_minutes", "buffer_minutes", "min_notice_hours", "horizon_days"].map((k) => [k, String(fd.get(k) ?? "")]));
  const parsed = rulesSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const { error } = await (await createClient()).from("agenda_settings").update(parsed.data).eq("id", true);
  if (error) return { message: "Não foi possível salvar." };
  done();
  return { ok: true, message: "Regras salvas." };
}

/** Salva a semana inteira: um campo por dia com faixas livres ("8-12, 15-19"; vazio = sem atendimento). */
export async function saveWeekAction(_p: FormState, fd: FormData): Promise<FormState> {
  const user = await getActionUser();
  if (!user) return { message: "Sua sessão expirou. Entre novamente." };
  if (user.role !== "admin") return { message: "Somente administradores alteram os horários semanais." };
  const values: Record<string, string> = {};
  const errors: Record<string, string> = {};
  const parsed: { weekday: number; start_time: string; end_time: string }[] = [];
  for (let wd = 0; wd < 7; wd++) {
    const k = `day_${wd}`;
    values[k] = String(fd.get(k) ?? "");
    const r = parseRanges(values[k]);
    if (!r.ok) errors[k] = r.error;
    else parsed.push(...r.ranges.map((x) => ({ weekday: wd, ...x })));
  }
  if (Object.keys(errors).length) return { errors, values };
  // aplica só a diferença (não apaga a semana inteira para recriar)
  const supabase = await createClient();
  const { data: cur } = await supabase.from("agenda_availability").select("id, weekday, start_time, end_time");
  const key = (r: { weekday: number; start_time: string; end_time: string }) => `${r.weekday}|${r.start_time.slice(0, 5)}|${r.end_time.slice(0, 5)}`;
  const wanted = new Set(parsed.map(key));
  const have = new Set((cur ?? []).map(key));
  const remove = (cur ?? []).filter((r) => !wanted.has(key(r))).map((r) => r.id);
  const add = parsed.filter((r) => !have.has(key(r)));
  if (remove.length) {
    const { error } = await supabase.from("agenda_availability").delete().in("id", remove);
    if (error) return { message: "Não foi possível salvar.", values };
  }
  if (add.length) {
    const { error } = await supabase.from("agenda_availability").insert(add);
    if (error) return { message: "Não foi possível salvar.", values };
  }
  done();
  return { ok: true, message: "Horários da semana salvos." };
}

/** Horário especial numa data (substitui o semanal só naquele dia). */
export async function saveDateHoursAction(_p: FormState, fd: FormData): Promise<FormState> {
  const user = await getActionUser();
  if (!user) return { message: "Sua sessão expirou. Entre novamente." };
  const values = { day: String(fd.get("day") ?? ""), ranges: String(fd.get("ranges") ?? "") };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(values.day)) return { errors: { day: "Escolha a data." }, values };
  const today = new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);
  if (values.day < today) return { errors: { day: "A data já passou." }, values };
  const r = parseRanges(values.ranges);
  if (!r.ok) return { errors: { ranges: r.error }, values };
  if (r.ranges.length === 0) return { errors: { ranges: "Informe as faixas. Para não atender o dia inteiro, use Bloqueios." }, values };
  const supabase = await createClient();
  await supabase.from("agenda_date_hours").delete().eq("day", values.day);
  const { error } = await supabase.from("agenda_date_hours").insert(r.ranges.map((x) => ({ day: values.day, ...x, created_by: user.id })));
  if (error) return { message: "Não foi possível salvar.", values };
  done();
  const [y, m, d] = values.day.split("-").map(Number);
  return { ok: true, message: `Horário especial salvo para ${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()].toLowerCase()}, ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}.` };
}

export async function removeDateHoursAction(fd: FormData): Promise<void> {
  const user = await getActionUser();
  const day = String(fd.get("day") ?? "");
  if (!user || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
  await (await createClient()).from("agenda_date_hours").delete().eq("day", day);
  done();
}

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida.");
const optTime = z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d)?$/, "Use HH:MM.");
const blockSchema = z.object({ from: date, to: date, from_time: optTime, to_time: optTime, reason: z.string().trim().max(200).optional() })
  .refine((v) => v.to >= v.from, { path: ["to"], message: "A data final precisa ser igual ou depois da inicial." })
  .refine((v) => `${v.to} ${v.to_time || "24:00"}` > `${v.from} ${v.from_time || "00:00"}`, { path: ["to_time"], message: "O fim precisa ser depois do início." });

export async function addBlockAction(_p: FormState, fd: FormData): Promise<FormState> {
  const user = await getActionUser();
  if (!user) return { message: "Sua sessão expirou. Entre novamente." };
  const values = {
    from: String(fd.get("from") ?? ""), to: String(fd.get("to") ?? "") || String(fd.get("from") ?? ""),
    from_time: String(fd.get("from_time") ?? ""), to_time: String(fd.get("to_time") ?? ""), reason: String(fd.get("reason") ?? ""),
  };
  const parsed = blockSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const [fy, fm, fd2] = parsed.data.from.split("-").map(Number);
  const [ty, tm, td] = parsed.data.to.split("-").map(Number);
  const mins = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
  const { error } = await (await createClient()).from("agenda_blocks").insert({
    starts_at: atBrasilia(fy, fm - 1, fd2, parsed.data.from_time ? mins(parsed.data.from_time) : 0).toISOString(),
    ends_at: parsed.data.to_time ? atBrasilia(ty, tm - 1, td, mins(parsed.data.to_time)).toISOString() : atBrasilia(ty, tm - 1, td + 1, 0).toISOString(),
    reason: parsed.data.reason || null, created_by: user.id,
  });
  if (error) return { message: "Não foi possível bloquear.", values };
  done();
  return { ok: true, message: "Período bloqueado." };
}

export async function removeBlockAction(fd: FormData): Promise<void> {
  const user = await getActionUser();
  const id = uuidSchema.safeParse(fd.get("id"));
  if (!user || !id.success) return;
  await (await createClient()).from("agenda_blocks").delete().eq("id", id.data);
  done();
}

const bookSchema = z.object({
  slot: z.string().datetime({ offset: true, message: "Escolha um horário." }),
  title: z.string().trim().min(3, "Informe um título.").max(200),
  contact_name: z.string().trim().max(120).optional(),
  phone: z.string().regex(/^(\d{10,15})?$/, "Use só números com DDI e DDD.").optional(),
  notes: z.string().trim().max(2000).optional(),
});

/** Marcação manual pelo CRM (cria o evento no Google pelo servidor). */
export async function bookMeetingAction(_p: FormState, fd: FormData): Promise<FormState> {
  const user = await getActionUser();
  if (!user) return { message: "Sua sessão expirou. Entre novamente." };
  const values = {
    slot: String(fd.get("slot") ?? ""), title: String(fd.get("title") ?? ""), contact_name: String(fd.get("contact_name") ?? ""),
    phone: String(fd.get("phone") ?? "").replace(/\D/g, ""), notes: String(fd.get("notes") ?? ""),
  };
  const parsed = bookSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const d = parsed.data;
  const r = await bookMeeting(createAdminClient(), {
    start: new Date(d.slot), title: d.title, contactName: d.contact_name || null, phone: d.phone || null, notes: d.notes || null,
    source: "user", userId: user.id,
  });
  if (!r.ok) return { message: r.message, values };
  done();
  return { ok: true, message: `Reunião marcada.${r.meetLink ? ` Meet: ${r.meetLink}` : ""}` };
}

export async function cancelMeetingAction(_p: FormState, fd: FormData): Promise<FormState> {
  const user = await getActionUser();
  const id = uuidSchema.safeParse(fd.get("id"));
  if (!user) return { message: "Sua sessão expirou." };
  if (!id.success) return { message: "Reunião inválida." };
  const r = await cancelMeeting(createAdminClient(), id.data);
  if (r.ok) done();
  return { ok: r.ok, message: r.message };
}

export async function setMeetingStatusAction(fd: FormData): Promise<void> {
  const user = await getActionUser();
  const id = uuidSchema.safeParse(fd.get("id"));
  const status = String(fd.get("status") ?? "");
  if (!user || !id.success || !["done", "no_show"].includes(status)) return;
  await (await createClient()).from("meetings").update({ status }).eq("id", id.data).eq("status", "scheduled");
  done();
}

export async function disconnectGoogleAction(_p: FormState, _fd: FormData): Promise<FormState> {
  void _fd;
  const user = await getActionUser();
  if (!user || user.role !== "admin") return { message: "Somente administradores." };
  await disconnectGoogle();
  done();
  return { ok: true, message: "Google Agenda desconectado." };
}
