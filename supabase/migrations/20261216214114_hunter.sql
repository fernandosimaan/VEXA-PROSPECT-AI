-- Vexa Prospect AI — 010 Hunter (Google Places): campos de origem, execução de campanhas e controle de cota.

alter table public.companies add column google_maps_url text;

alter table public.campaigns
  add column last_run_at      timestamptz,
  add column last_run_summary jsonb;

-- Uso da Places API (1 linha por execução). Base para o limite mensal da cota gratuita.
create table public.places_usage (
  id          uuid primary key default gen_random_uuid(),
  campaign_id uuid references public.campaigns (id) on delete set null,
  sku         text not null default 'text_search_enterprise'
              check (sku in ('text_search_pro', 'text_search_enterprise', 'place_details_enterprise')),
  requests    integer not null check (requests >= 0),
  results     integer not null default 0 check (results >= 0),
  created_by  uuid references public.profiles (id) default auth.uid(),
  created_at  timestamptz not null default now()
);
create index places_usage_created_idx on public.places_usage (created_at);
create index places_usage_campaign_idx on public.places_usage (campaign_id);
create index places_usage_created_by_idx on public.places_usage (created_by);

alter table public.places_usage enable row level security;
create policy places_usage_select on public.places_usage
  for select to authenticated using ((select private.is_active_user()));
create policy places_usage_insert on public.places_usage
  for insert to authenticated
  with check ((select private.is_active_user()) and created_by = (select auth.uid()));

revoke all on public.places_usage from anon, authenticated;
grant select, insert on public.places_usage to authenticated;
grant select, insert, update, delete on public.places_usage to service_role;

-- Requisições do mês corrente (fuso de Brasília), por SKU.
create or replace function public.places_usage_month(p_sku text default 'text_search_enterprise')
returns integer
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(sum(requests), 0)::integer
  from public.places_usage
  where sku = p_sku
    and created_at >= (date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo');
$$;

revoke execute on function public.places_usage_month(text) from public, anon;
grant execute on function public.places_usage_month(text) to authenticated, service_role;
