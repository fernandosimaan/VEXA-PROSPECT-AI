import "server-only";
import { createClient } from "@/lib/supabase/server";
import { brasiliaClock, dailyLimit, extraQuotaToday, limitToday } from "@/lib/bot/rules";
import { instanceStatus, uazConfigured } from "@/lib/bot/uazapi";
import { createGeminiProvider } from "@/lib/ai/providers/gemini";

export async function getBotOverview() {
  const supabase = await createClient();
  const today = brasiliaClock(new Date()).date;
  const dayStart = new Date(`${today}T00:00:00-03:00`).toISOString();
  const [{ data: settings }, { count: sentToday }, { data: conversations }, status] = await Promise.all([
    supabase.from("bot_settings").select("*").eq("id", true).single(),
    supabase.from("outreach_messages").select("id", { count: "exact", head: true }).eq("status", "sent").in("sent_via", ["bot", "crm"]).gte("sent_at", dayStart),
    supabase.from("conversations").select("id, phone, status, interest, summary, handoff_reason, resume_at, bot_paused_until, last_inbound_at, last_outbound_at, updated_at, company:companies(id, name, lead_score)")
      .order("updated_at", { ascending: false }).limit(40),
    uazConfigured() ? instanceStatus() : Promise.resolve({ connected: false, detail: "UAZAPI_BASE_URL / UAZAPI_INSTANCE_TOKEN não configurados" }),
  ]);
  return {
    settings: settings!,
    sentToday: sentToday ?? 0,
    limitToday: settings ? limitToday(settings, today) : 0,
    baseLimitToday: settings ? dailyLimit(settings.warmup_started_on, today, settings.daily_limit) : 0,
    extraToday: settings ? extraQuotaToday(settings, today) : 0,
    conversations: (conversations ?? []) as unknown as {
      id: string; phone: string; status: string; interest: string | null; summary: string | null; handoff_reason: string | null; resume_at: string | null; bot_paused_until: string | null;
      last_inbound_at: string | null; last_outbound_at: string | null; updated_at: string; company: { id: string; name: string; lead_score: number | null } | null;
    }[],
    whatsapp: status,
    gemini: createGeminiProvider().configured(),
    geminiTier: (process.env.GEMINI_TIER ?? "free").trim(),
  };
}

export async function getConversation(id: string) {
  const supabase = await createClient();
  const [{ data: conv }, { data: messages }, { data: cfg }] = await Promise.all([
    supabase.from("conversations").select("*, company:companies(id, name, segment, city, lead_score)").eq("id", id).maybeSingle(),
    supabase.from("conversation_messages").select("id, direction, kind, content, sent_by, created_at").eq("conversation_id", id).order("created_at").limit(300),
    supabase.from("bot_settings").select("human_pause_hours").eq("id", true).maybeSingle(),
  ]);
  return conv ? { conv: conv as typeof conv & { company: { id: string; name: string; segment: string | null; city: string | null; lead_score: number | null } | null }, messages: messages ?? [], pauseHours: cfg?.human_pause_hours ?? 2 } : null;
}

/** Conversas do bot com a empresa (mais recente primeiro), para a ficha da empresa. */
export async function listCompanyConversations(companyId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("conversations")
    .select("id, phone, status, interest, summary, discovery, resume_at, resume_note, bot_paused_until, last_inbound_at, last_outbound_at, updated_at, meeting:meetings!conversations_meeting_id_fkey(starts_at, status)")
    .eq("company_id", companyId).order("updated_at", { ascending: false }).limit(3);
  // a ficha da empresa não pode cair por causa deste quadro: registra o erro e segue sem ele
  if (error) console.error("[bot] falha ao carregar conversas da empresa:", error.message);
  return (data ?? []) as unknown as import("@/lib/bot/labels").ConversationRow[];
}

