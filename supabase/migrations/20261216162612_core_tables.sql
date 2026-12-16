-- Vexa Prospect AI — 002 Tabelas principais (módulos B–G + apoio).

-- Normalização (código convencional, usada em deduplicação) ---------------------
create or replace function public.normalize_domain(url text)
returns text language sql immutable set search_path = '' as $$
  select nullif(
    regexp_replace(
      regexp_replace(lower(btrim(url)), '^[a-z][a-z0-9+.-]*://', ''),  -- protocolo
      '^www\.|[:/?#].*$', '', 'g'),                                       -- www, porta, caminho
    '');
$$;

-- Somente dígitos; números BR com 10–11 dígitos recebem DDI 55.
create or replace function public.normalize_phone(phone text)
returns text language sql immutable set search_path = '' as $$
  select case
    when d = '' then null
    when length(d) in (10, 11) then '55' || d
    else d
  end
  from (select regexp_replace(coalesce(phone, ''), '\D', '', 'g') as d) s;
$$;

-- Módulo B — Empresas e contatos ---------------------------------------------------
create table public.companies (
  id               uuid primary key default gen_random_uuid(),
  name             text not null check (btrim(name) <> ''),
  website          text,
  website_domain   text,
  phone            text,
  phone_normalized text,
  email            text,
  instagram_url    text,
  address          text,
  city             text,
  state            text,
  segment          text,
  source           text not null default 'manual',
  source_id        text,
  status           text not null default 'new'
                   check (status in ('new', 'qualified', 'disqualified', 'client', 'inactive')),
  do_not_contact   boolean not null default false,
  notes            text,
  archived_at      timestamptz,
  created_by       uuid references public.profiles (id) default auth.uid(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create unique index companies_source_uidx on public.companies (source, source_id) where source_id is not null;
create index companies_domain_idx on public.companies (website_domain) where website_domain is not null;
create index companies_phone_idx on public.companies (phone_normalized) where phone_normalized is not null;
create index companies_name_trgm_idx on public.companies using gin (name extensions.gin_trgm_ops);
create index companies_city_segment_idx on public.companies (city, segment);
create index companies_status_idx on public.companies (status) where archived_at is null;

create or replace function public.companies_normalize()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.name := btrim(new.name);
  new.website_domain := public.normalize_domain(new.website);
  new.phone_normalized := public.normalize_phone(new.phone);
  new.email := nullif(lower(btrim(new.email)), '');
  return new;
end $$;

create trigger companies_normalize before insert or update on public.companies
  for each row execute function public.companies_normalize();
create trigger companies_updated_at before update on public.companies
  for each row execute function public.set_updated_at();

create table public.contacts (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies (id) on delete restrict,
  name        text not null check (btrim(name) <> ''),
  position    text,
  email       text,
  phone       text,
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index contacts_company_idx on public.contacts (company_id);
create trigger contacts_updated_at before update on public.contacts
  for each row execute function public.set_updated_at();

-- Módulo D (catálogo) — Serviços --------------------------------------------------
create table public.services (
  id              uuid primary key default gen_random_uuid(),
  name            text not null unique,
  description     text,
  target_audience text,
  problems_solved text,
  benefits        text,
  active          boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create trigger services_updated_at before update on public.services
  for each row execute function public.set_updated_at();

-- Módulo C — Campanhas -------------------------------------------------------------
create table public.campaigns (
  id                uuid primary key default gen_random_uuid(),
  name              text not null check (btrim(name) <> ''),
  segment           text,
  location          text,
  search_parameters jsonb not null default '{}'::jsonb,
  target_quantity   integer check (target_quantity > 0),
  daily_limit       integer check (daily_limit > 0),
  status            text not null default 'draft'
                    check (status in ('draft', 'active', 'paused', 'completed', 'cancelled')),
  created_by        uuid references public.profiles (id) default auth.uid(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index campaigns_status_idx on public.campaigns (status);
create trigger campaigns_updated_at before update on public.campaigns
  for each row execute function public.set_updated_at();

create table public.campaign_services (
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  service_id  uuid not null references public.services (id) on delete restrict,
  primary key (campaign_id, service_id)
);
create index campaign_services_service_idx on public.campaign_services (service_id);

create table public.campaign_leads (
  id          uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  company_id  uuid not null references public.companies (id) on delete restrict,
  created_at  timestamptz not null default now(),
  unique (campaign_id, company_id)
);
create index campaign_leads_company_idx on public.campaign_leads (company_id);

-- Módulo G (parcial) — logs de IA (referenciado por audits/outreach) ---------------
create table public.ai_logs (
  id                uuid primary key default gen_random_uuid(),
  provider          text not null check (provider in ('anthropic', 'openai', 'google')),
  model             text not null,
  task_type         text not null,
  tokens_input      integer not null default 0 check (tokens_input >= 0),
  tokens_output     integer not null default 0 check (tokens_output >= 0),
  estimated_cost    numeric(12, 6) not null default 0 check (estimated_cost >= 0),
  execution_time_ms integer check (execution_time_ms >= 0),
  status            text not null check (status in ('success', 'error')),
  error_message     text,
  company_id        uuid references public.companies (id) on delete set null,
  campaign_id       uuid references public.campaigns (id) on delete set null,
  request_id        uuid,
  created_at        timestamptz not null default now()
);
create index ai_logs_created_idx on public.ai_logs (created_at);
create index ai_logs_campaign_idx on public.ai_logs (campaign_id, created_at);
create index ai_logs_company_idx on public.ai_logs (company_id);

-- Módulo D — Inteligência comercial ------------------------------------------------
create table public.audits (
  id                     uuid primary key default gen_random_uuid(),
  company_id             uuid not null references public.companies (id) on delete restrict,
  version                integer not null,
  summary                text,
  observed_facts         jsonb not null default '[]'::jsonb,
  hypotheses             jsonb not null default '[]'::jsonb,
  opportunities          jsonb not null default '[]'::jsonb,
  confidence             numeric(3, 2) check (confidence between 0 and 1),
  sources                jsonb not null default '[]'::jsonb,
  recommended_service_id uuid references public.services (id) on delete restrict,
  input_hash             text,
  ai_log_id              uuid references public.ai_logs (id) on delete set null,
  created_by             uuid references public.profiles (id) default auth.uid(),
  created_at             timestamptz not null default now(),
  unique (company_id, version)
);
create index audits_company_idx on public.audits (company_id, version desc);
create index audits_service_idx on public.audits (recommended_service_id);

-- versão sequencial por empresa
create or replace function public.audits_set_version()
returns trigger language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('audits:' || new.company_id::text));
  select coalesce(max(version), 0) + 1 into new.version
    from public.audits where company_id = new.company_id;
  return new;
end $$;
create trigger audits_version before insert on public.audits
  for each row execute function public.audits_set_version();

create table public.lead_scores (
  id                  uuid primary key default gen_random_uuid(),
  company_id          uuid not null references public.companies (id) on delete restrict,
  audit_id            uuid references public.audits (id) on delete restrict,
  score               integer not null check (score between 0 and 100),
  deterministic_score integer check (deterministic_score between 0 and 100),
  ai_score            integer check (ai_score between 0 and 100),
  criteria            jsonb not null default '{}'::jsonb,
  justification       text not null check (btrim(justification) <> ''),
  created_at          timestamptz not null default now()
);
create index lead_scores_company_idx on public.lead_scores (company_id, created_at desc);

-- Módulo E — CRM ----------------------------------------------------------------------
create table public.deals (
  id                  uuid primary key default gen_random_uuid(),
  company_id          uuid not null references public.companies (id) on delete restrict,
  contact_id          uuid references public.contacts (id) on delete set null,
  service_id          uuid references public.services (id) on delete restrict,
  stage               text not null default 'new_lead' check (stage in (
                        'new_lead', 'analyzing', 'qualified', 'outreach_ready', 'contacted',
                        'replied', 'meeting_scheduled', 'meeting_done', 'proposal_sent',
                        'negotiation', 'won', 'lost')),
  estimated_value     numeric(12, 2) check (estimated_value >= 0),
  proposal_value      numeric(12, 2) check (proposal_value >= 0),
  probability         integer check (probability between 0 and 100),
  expected_close_date date,
  responsible_user    uuid references public.profiles (id) on delete set null,
  closed_at           timestamptz,
  lost_reason         text,
  archived_at         timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index deals_company_idx on public.deals (company_id);
create index deals_stage_idx on public.deals (stage) where archived_at is null;
create index deals_responsible_idx on public.deals (responsible_user);
create index deals_service_idx on public.deals (service_id);
create index deals_contact_idx on public.deals (contact_id);

create or replace function public.deals_stage_fields()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.stage in ('won', 'lost') then
    if tg_op = 'INSERT' or old.stage is distinct from new.stage then
      new.closed_at := coalesce(new.closed_at, now());
    end if;
  else
    new.closed_at := null;
  end if;
  if new.stage <> 'lost' then new.lost_reason := null; end if;
  return new;
end $$;
create trigger deals_stage_fields before insert or update on public.deals
  for each row execute function public.deals_stage_fields();
create trigger deals_updated_at before update on public.deals
  for each row execute function public.set_updated_at();

-- Garante coerência company_id x deal_id x contact_id em tabelas filhas
create or replace function public.ensure_company_consistency()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_company uuid;
  v_deal    uuid := (to_jsonb(new) ->> 'deal_id')::uuid;
  v_contact uuid := (to_jsonb(new) ->> 'contact_id')::uuid;
begin
  if v_deal is not null then
    select company_id into v_company from public.deals where id = v_deal;
    if new.company_id is null then
      new.company_id := v_company;
    elsif v_company is distinct from new.company_id then
      raise exception 'deal_id pertence a outra empresa' using errcode = '23514';
    end if;
  end if;
  if v_contact is not null then
    select company_id into v_company from public.contacts where id = v_contact;
    if new.company_id is null then
      new.company_id := v_company;
    elsif v_company is distinct from new.company_id then
      raise exception 'contact_id pertence a outra empresa' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;

create trigger deals_consistency before insert or update on public.deals
  for each row execute function public.ensure_company_consistency();

create table public.tasks (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid references public.companies (id) on delete restrict,
  deal_id      uuid references public.deals (id) on delete restrict,
  title        text not null check (btrim(title) <> ''),
  description  text,
  due_date     timestamptz,
  priority     text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  status       text not null default 'pending' check (status in ('pending', 'done', 'cancelled')),
  assigned_to  uuid references public.profiles (id) on delete set null,
  created_by   uuid references public.profiles (id) default auth.uid(),
  completed_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index tasks_company_idx on public.tasks (company_id);
create index tasks_deal_idx on public.tasks (deal_id);
create index tasks_open_idx on public.tasks (assigned_to, due_date) where status = 'pending';

create or replace function public.tasks_status_fields()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'done' then
    new.completed_at := coalesce(new.completed_at, now());
  else
    new.completed_at := null;
  end if;
  return new;
end $$;
create trigger tasks_status_fields before insert or update on public.tasks
  for each row execute function public.tasks_status_fields();
create trigger tasks_consistency before insert or update on public.tasks
  for each row execute function public.ensure_company_consistency();
create trigger tasks_updated_at before update on public.tasks
  for each row execute function public.set_updated_at();

create table public.interactions (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete restrict,
  deal_id    uuid references public.deals (id) on delete restrict,
  contact_id uuid references public.contacts (id) on delete set null,
  channel    text not null check (channel in ('email', 'phone', 'whatsapp', 'instagram', 'linkedin', 'meeting', 'other')),
  type       text not null default 'message' check (type in ('message', 'call', 'meeting', 'note')),
  content    text,
  direction  text not null check (direction in ('inbound', 'outbound', 'internal')),
  created_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index interactions_company_idx on public.interactions (company_id, created_at desc);
create index interactions_deal_idx on public.interactions (deal_id);
create index interactions_contact_idx on public.interactions (contact_id);
create trigger interactions_consistency before insert or update on public.interactions
  for each row execute function public.ensure_company_consistency();

-- Módulo F — Abordagens e propostas ------------------------------------------------
create table public.outreach_messages (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies (id) on delete restrict,
  deal_id     uuid references public.deals (id) on delete restrict,
  contact_id  uuid references public.contacts (id) on delete set null,
  audit_id    uuid references public.audits (id) on delete restrict,
  channel     text not null check (channel in ('email', 'phone', 'whatsapp', 'instagram', 'linkedin', 'other')),
  subject     text,
  content     text not null check (btrim(content) <> ''),
  status      text not null default 'draft' check (status in ('draft', 'approved', 'rejected', 'sent')),
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  sent_at     timestamptz,
  ai_log_id   uuid references public.ai_logs (id) on delete set null,
  created_by  uuid references public.profiles (id) default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint outreach_approval_required check (
    status not in ('approved', 'sent') or (approved_by is not null and approved_at is not null)),
  constraint outreach_sent_at_required check (status <> 'sent' or sent_at is not null)
);
create index outreach_company_idx on public.outreach_messages (company_id);
create index outreach_status_idx on public.outreach_messages (status);
create index outreach_deal_idx on public.outreach_messages (deal_id);
create index outreach_audit_idx on public.outreach_messages (audit_id);

create or replace function public.outreach_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- aprovação registrada com o usuário autenticado
  if new.status = 'approved' then
    if tg_op = 'INSERT' then
      new.approved_by := coalesce(auth.uid(), new.approved_by);
      new.approved_at := now();
    elsif old.status <> 'approved' then
      new.approved_by := coalesce(auth.uid(), new.approved_by);
      new.approved_at := now();
    end if;
  end if;
  -- envio só a partir de mensagem aprovada
  if new.status = 'sent' then
    if tg_op = 'INSERT' then
      raise exception 'Mensagem precisa estar aprovada antes do envio' using errcode = '23514';
    elsif old.status not in ('approved', 'sent') then
      raise exception 'Mensagem precisa estar aprovada antes do envio' using errcode = '23514';
    end if;
  end if;
  -- nunca aprovar/enviar para quem pediu não contato
  if new.status in ('approved', 'sent')
     and exists (select 1 from public.companies c where c.id = new.company_id and c.do_not_contact) then
    raise exception 'Empresa marcada como não contatar' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger outreach_guard before insert or update on public.outreach_messages
  for each row execute function public.outreach_guard();
create trigger outreach_consistency before insert or update on public.outreach_messages
  for each row execute function public.ensure_company_consistency();
create trigger outreach_updated_at before update on public.outreach_messages
  for each row execute function public.set_updated_at();

create table public.proposals (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies (id) on delete restrict,
  deal_id     uuid references public.deals (id) on delete restrict,
  service_id  uuid references public.services (id) on delete restrict,
  value       numeric(12, 2) not null check (value >= 0),
  status      text not null default 'draft' check (status in ('draft', 'sent', 'accepted', 'rejected', 'expired')),
  sent_at     timestamptz,
  valid_until date,
  notes       text,
  created_by  uuid references public.profiles (id) default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index proposals_company_idx on public.proposals (company_id);
create index proposals_deal_idx on public.proposals (deal_id);
create index proposals_service_idx on public.proposals (service_id);
create index proposals_status_idx on public.proposals (status);
create trigger proposals_consistency before insert or update on public.proposals
  for each row execute function public.ensure_company_consistency();
create trigger proposals_updated_at before update on public.proposals
  for each row execute function public.set_updated_at();

-- Módulo G — Automações e configurações --------------------------------------------
create table public.automation_requests (
  id              uuid primary key default gen_random_uuid(),
  operation       text not null check (operation in (
                    'company.sync', 'campaign.start', 'audit.request', 'score.request',
                    'outreach.generate', 'execution.status')),
  idempotency_key text not null unique,
  payload         jsonb not null default '{}'::jsonb,
  status          text not null default 'pending' check (status in ('pending', 'running', 'done', 'error')),
  result          jsonb,
  error_message   text,
  requested_by    uuid references public.profiles (id) default auth.uid(),
  requested_at    timestamptz not null default now(),
  started_at      timestamptz,
  finished_at     timestamptz
);
create index automation_requests_status_idx on public.automation_requests (status, requested_at);

create table public.automation_logs (
  id            uuid primary key default gen_random_uuid(),
  workflow_name text not null,
  execution_id  text,
  request_id    uuid references public.automation_requests (id) on delete set null,
  status        text not null check (status in ('started', 'success', 'error')),
  error_message text,
  payload       jsonb,
  started_at    timestamptz,
  finished_at   timestamptz,
  created_at    timestamptz not null default now()
);
create index automation_logs_request_idx on public.automation_logs (request_id);
create index automation_logs_created_idx on public.automation_logs (workflow_name, created_at desc);

create table public.integration_settings (
  id            uuid primary key default gen_random_uuid(),
  provider      text not null unique,
  configuration jsonb not null default '{}'::jsonb,
  enabled       boolean not null default false,
  updated_at    timestamptz not null default now(),
  -- proteção contra gravar segredos aqui (usar variáveis de ambiente)
  constraint integration_settings_no_secrets check (
    not (configuration ?| array['api_key', 'apikey', 'secret', 'token', 'password', 'service_role_key']))
);
comment on table public.integration_settings is 'Configuração NÃO sensível. Credenciais ficam em variáveis de ambiente.';
create trigger integration_settings_updated_at before update on public.integration_settings
  for each row execute function public.set_updated_at();

create table public.ai_budgets (
  id          uuid primary key default gen_random_uuid(),
  scope       text not null check (scope in ('global', 'campaign')),
  campaign_id uuid references public.campaigns (id) on delete cascade,
  period      text not null check (period in ('day', 'month')),
  limit_usd   numeric(10, 2) not null check (limit_usd > 0),
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint ai_budgets_scope_campaign check ((scope = 'campaign') = (campaign_id is not null)),
  unique nulls not distinct (scope, campaign_id, period)
);
create trigger ai_budgets_updated_at before update on public.ai_budgets
  for each row execute function public.set_updated_at();
