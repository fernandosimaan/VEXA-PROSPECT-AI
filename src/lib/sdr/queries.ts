import "server-only";
import { createClient } from "@/lib/supabase/server";
import { PAGE_SIZE } from "@/lib/crm/validation";

const FIELDS = "id, company_id, channel, subject, content, status, diagnosis, qualification_questions, next_action, warnings, rejected_reason, created_at, approved_at, sent_at, service:services(name)";

export type OutreachRow = {
  id: string; company_id: string; channel: string; subject: string | null; content: string; status: string;
  diagnosis: string | null; qualification_questions: string[]; next_action: string | null; warnings: string[];
  rejected_reason: string | null; created_at: string; approved_at: string | null; sent_at: string | null;
  service: { name: string } | null;
  company?: { name: string; phone_normalized: string | null; email: string | null; lead_score: number | null; do_not_contact: boolean } | null;
};

export async function listCompanyOutreach(companyId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("outreach_messages").select(FIELDS).eq("company_id", companyId).order("created_at", { ascending: false }).limit(10);
  return (data ?? []) as unknown as OutreachRow[];
}

export async function listOutreach(status: string, page: number) {
  const supabase = await createClient();
  const from = (page - 1) * PAGE_SIZE;
  let q = supabase.from("outreach_messages")
    .select(`${FIELDS}, company:companies(name, phone_normalized, email, lead_score, do_not_contact)`, { count: "exact" });
  if (status !== "all") q = q.eq("status", status);
  const { data, count } = await q.order("created_at", { ascending: false }).range(from, from + PAGE_SIZE - 1);
  return { rows: (data ?? []) as unknown as OutreachRow[], total: count ?? 0 };
}

export async function outreachCounts() {
  const supabase = await createClient();
  const statuses = ["draft", "approved", "sent", "rejected"] as const;
  const res = await Promise.all(statuses.map((s) => supabase.from("outreach_messages").select("id", { count: "exact", head: true }).eq("status", s)));
  return Object.fromEntries(statuses.map((s, i) => [s, res[i].count ?? 0])) as Record<(typeof statuses)[number], number>;
}
