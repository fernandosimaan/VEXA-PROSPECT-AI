import "server-only";
import { createClient } from "@/lib/supabase/server";
import { googleStatus, GoogleError } from "@/lib/agenda/google";
import { availableSlots } from "@/lib/agenda/service";

export async function getAgendaOverview() {
  const supabase = await createClient();
  const now = new Date();
  const [{ data: rules }, { data: weekly }, { data: blocks }, { data: meetings }, google] = await Promise.all([
    supabase.from("agenda_settings").select("meeting_minutes, buffer_minutes, min_notice_hours, horizon_days").eq("id", true).single(),
    supabase.from("agenda_availability").select("id, weekday, start_time, end_time").order("weekday").order("start_time"),
    supabase.from("agenda_blocks").select("id, starts_at, ends_at, reason").gte("ends_at", now.toISOString()).order("starts_at"),
    supabase.from("meetings").select("id, title, contact_name, phone, starts_at, ends_at, status, source, meet_link, company:companies(id, name)")
      .gte("ends_at", new Date(now.getTime() - 7 * 86_400_000).toISOString()).order("starts_at").limit(100),
    googleStatus().catch(() => ({ configured: false, connected: false, email: null })),
  ]);
  let slots: Date[] = [];
  let slotsError: string | null = null;
  if (google.connected) {
    try { slots = await availableSlots(supabase as never, { limit: 40 }); }
    catch (e) { slotsError = e instanceof GoogleError ? e.message : "Não foi possível calcular os horários livres."; }
  }
  return { rules: rules!, weekly: weekly ?? [], blocks: blocks ?? [], meetings: meetings ?? [], google, slots, slotsError };
}
