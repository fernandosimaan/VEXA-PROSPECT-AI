import "server-only";
import { createClient } from "@/lib/supabase/server";

export async function listCampaigns() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("campaigns")
    .select("id, name, segment, location, target_quantity, status, last_run_at, last_run_summary, created_at, campaign_leads(count)")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(`Falha ao listar campanhas: ${error.message}`);
  return data ?? [];
}

export async function getCampaign(id: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("campaigns")
    .select("*, campaign_services(service:services(id, name))")
    .eq("id", id)
    .maybeSingle();
  return data;
}

export async function listCampaignCompanies(campaignId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("campaign_leads")
    .select("created_at, company:companies!inner(id, name, city, state, phone, website_domain, google_maps_url, source, archived_at, do_not_contact)")
    .eq("campaign_id", campaignId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(`Falha ao listar empresas da campanha: ${error.message}`);
  return data ?? [];
}

export async function placesUsageThisMonth() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("places_usage_month", { p_sku: "text_search_enterprise" });
  return data ?? 0;
}

export async function listActiveServices() {
  const supabase = await createClient();
  const { data } = await supabase.from("services").select("id, name").eq("active", true).order("name");
  return data ?? [];
}
