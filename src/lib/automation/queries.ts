import "server-only";
import { createClient } from "@/lib/supabase/server";

export async function listAutomationRequests() {
  const supabase = await createClient();
  const { data } = await supabase.from("automation_requests")
    .select("id, operation, status, result, error_message, requested_at, started_at, finished_at, requested_by")
    .order("requested_at", { ascending: false }).limit(30);
  return data ?? [];
}
