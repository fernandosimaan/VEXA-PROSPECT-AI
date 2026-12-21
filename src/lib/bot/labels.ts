// Rótulos e "cartão" da conversa do bot — puro (usado nas telas do bot e na ficha da empresa).
import { formatSlot } from "@/lib/agenda/slots";
import { discoveryLines, mergeDiscovery } from "@/lib/bot/rules";

export const CONV_STATUS: Record<string, { label: string; tone: "brand" | "warning" | "neutral" | "danger" }> = {
  bot: { label: "Com o bot", tone: "brand" }, human: { label: "Com você", tone: "warning" },
  closed: { label: "Encerrada", tone: "neutral" }, opted_out: { label: "Pediu para sair", tone: "danger" },
};
export const INTEREST_LABEL: Record<string, string> = { none: "sem interesse", low: "baixo", medium: "médio", high: "alto" };

export type ConversationRow = {
  id: string; phone: string; status: string; interest: string | null; summary: string | null; discovery: unknown;
  resume_at: string | null; resume_note: string | null; last_inbound_at: string | null; last_outbound_at: string | null;
  bot_paused_until?: string | null;
  meeting: { starts_at: string; status: string } | null;
};

/** O que a ficha da empresa mostra da conversa no WhatsApp (sem consultas, testável). */
export function conversationCard(c: ConversationRow, now = new Date()) {
  const st = CONV_STATUS[c.status] ?? CONV_STATUS.bot;
  const last = [c.last_inbound_at, c.last_outbound_at].filter(Boolean).sort().at(-1) ?? null;
  const meetingAhead = c.meeting && c.meeting.status === "scheduled" && new Date(c.meeting.starts_at) > now ? c.meeting : null;
  return {
    href: `/bot/${c.id}`,
    phone: `+${c.phone}`,
    status: st,
    interest: c.interest ? INTEREST_LABEL[c.interest] ?? c.interest : null,
    lastActivity: last,
    facts: discoveryLines(mergeDiscovery(c.discovery)).map((l) => l.slice(2)),
    summary: c.summary?.trim() || null,
    meeting: meetingAhead ? `Reunião marcada: ${formatSlot(new Date(meetingAhead.starts_at))}` : null,
    pause: c.status === "human" && c.bot_paused_until && new Date(c.bot_paused_until) > now
      ? `Vocês responderam · o bot volta sozinho em ${formatSlot(new Date(c.bot_paused_until))} se ninguém da equipe mandar mais nada`
      : null,
    resume: c.resume_at && c.status === "bot"
      ? `Pediu para conversar depois · o bot volta em ${formatSlot(new Date(c.resume_at))}${c.resume_note ? ` (${c.resume_note.split(" — ")[0]})` : ""}`
      : null,
  };
}
