import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "./helpers/fake-supabase";

vi.mock("server-only", () => ({}));
const g = vi.hoisted(() => ({ googleBusy: vi.fn(), createMeetEvent: vi.fn(), deleteEvent: vi.fn() }));
vi.mock("@/lib/agenda/google", async () => {
  class GoogleError extends Error { constructor(public kind: string, m: string) { super(m); } }
  return { ...g, GoogleError };
});
import { availableSlots, bookMeeting, cancelMeeting } from "@/lib/agenda/service";
import { GoogleError } from "@/lib/agenda/google";

const bsb = (s: string) => new Date(`${s}-03:00`);
const weekly = [1, 2, 3, 4, 5].flatMap((d) => [{ weekday: d, start_time: "09:00:00", end_time: "12:00:00" }, { weekday: d, start_time: "14:00:00", end_time: "18:00:00" }]);
function setup(extra: Record<string, Record<string, unknown>[]> = {}) {
  const f = fakeSupabase({
    agenda_settings: [{ id: true, meeting_minutes: 30, buffer_minutes: 15, min_notice_hours: 3, horizon_days: 14 }],
    agenda_availability: weekly, agenda_date_hours: [], agenda_blocks: [], meetings: [], ...extra,
  });
  return { f, db: f.client as never };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(bsb("2026-12-21T08:00:00"));
  g.googleBusy.mockResolvedValue([]);
  g.createMeetEvent.mockResolvedValue({ eventId: "EV1", meetLink: "https://meet.google.com/abc-defg-hij" });
  g.deleteEvent.mockResolvedValue(undefined);
});

describe("agenda: horários e marcação", () => {
  it("compromisso pessoal no Google e reunião marcada no CRM bloqueiam horários", async () => {
    g.googleBusy.mockResolvedValue([{ start: bsb("2026-12-21T11:00:00"), end: bsb("2026-12-21T12:00:00") }]);
    const { db } = setup({ meetings: [{ status: "scheduled", starts_at: bsb("2026-12-21T14:00:00").toISOString(), ends_at: bsb("2026-12-21T14:30:00").toISOString() }] });
    const s = await availableSlots(db, { limit: 1 });
    expect(s[0].toISOString()).toBe(bsb("2026-12-21T15:00:00").toISOString());
  });
  it("horário especial cadastrado numa data é usado pelo cálculo (sábado de plantão)", async () => {
    const { db } = setup({ agenda_date_hours: [{ day: "2026-12-26", start_time: "10:00:00", end_time: "11:00:00" }] });
    const s = await availableSlots(db);
    expect(s.filter((d) => d.toISOString().startsWith("2026-12-26")).map((d) => d.toISOString())).toEqual(["2026-12-26T13:00:00.000Z", "2026-12-26T13:30:00.000Z"]);
  });
  it("marca: cria evento com Meet no Google e grava a reunião ligada à empresa/conversa", async () => {
    const { f, db } = setup();
    const r = await bookMeeting(db, { start: bsb("2026-12-22T10:00:00"), title: "Vexa × Odonto", companyId: "c1", conversationId: "v1", phone: "5561988887777", source: "bot" });
    expect(r).toMatchObject({ ok: true, meetLink: "https://meet.google.com/abc-defg-hij" });
    expect(g.createMeetEvent).toHaveBeenCalledWith(expect.objectContaining({ title: "Vexa × Odonto", end: bsb("2026-12-22T10:30:00"), description: expect.stringContaining("wa.me/5561988887777") }));
    expect(f.rows("meetings")[0]).toMatchObject({ company_id: "c1", conversation_id: "v1", source: "bot", google_event_id: "EV1", meet_link: "https://meet.google.com/abc-defg-hij" });
  });
  it("horário que ficou ocupado é recusado sem criar evento", async () => {
    const { db } = setup({ meetings: [{ status: "scheduled", starts_at: bsb("2026-12-22T10:00:00").toISOString(), ends_at: bsb("2026-12-22T10:30:00").toISOString() }] });
    expect(await bookMeeting(db, { start: bsb("2026-12-22T10:00:00"), title: "X", source: "bot" })).toMatchObject({ ok: false, reason: "taken" });
    expect(g.createMeetEvent).not.toHaveBeenCalled();
  });
  it("horário fora da grade, fim de semana ou sem antecedência é recusado", async () => {
    const { db } = setup();
    for (const s of ["2026-12-22T10:10:00", "2026-12-26T10:00:00", "2026-12-21T09:00:00"])
      expect(await bookMeeting(db, { start: bsb(s), title: "X", source: "user" })).toMatchObject({ ok: false, reason: "taken" });
  });
  it("Google fora do ar: não marca e explica", async () => {
    g.googleBusy.mockRejectedValue(new GoogleError("revoked", "A conexão com o Google Agenda expirou"));
    const { f, db } = setup();
    expect(await bookMeeting(db, { start: bsb("2026-12-22T10:00:00"), title: "X", source: "bot" })).toMatchObject({ ok: false, reason: "google", message: expect.stringContaining("expirou") });
    expect(f.rows("meetings")).toHaveLength(0);
  });
  it("corrida: se o banco recusar (outro cliente pegou o horário), o evento do Google é apagado", async () => {
    const { f, db } = setup();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const client = f.client as any;
    const orig = client.from.bind(client);
    client.from = (t: string) => {
      const q = orig(t);
      if (t === "meetings") q.insert = () => ({ select: () => ({ single: async () => ({ data: null, error: { code: "23P01", message: "exclusion" } }) }) });
      return q;
    };
    expect(await bookMeeting(db, { start: bsb("2026-12-22T10:00:00"), title: "X", source: "bot" })).toMatchObject({ ok: false, reason: "taken" });
    expect(g.deleteEvent).toHaveBeenCalledWith("EV1");
  });
  it("cancelar remove do Google e marca como cancelada; não cancela duas vezes", async () => {
    const { f, db } = setup({ meetings: [{ id: "m1", status: "scheduled", google_event_id: "EV9", starts_at: "2026-12-22T13:00:00Z", ends_at: "2026-12-22T13:30:00Z" }] });
    expect((await cancelMeeting(db, "m1")).ok).toBe(true);
    expect(g.deleteEvent).toHaveBeenCalledWith("EV9");
    expect(f.rows("meetings")[0].status).toBe("cancelled");
    expect((await cancelMeeting(db, "m1")).ok).toBe(false);
  });
  it("cancelar com falha no Google mantém a reunião marcada", async () => {
    g.deleteEvent.mockRejectedValue(new GoogleError("api", "Google Agenda: erro 500"));
    const { f, db } = setup({ meetings: [{ id: "m1", status: "scheduled", google_event_id: "EV9" }] });
    expect((await cancelMeeting(db, "m1")).ok).toBe(false);
    expect(f.rows("meetings")[0].status).toBe("scheduled");
  });
});
