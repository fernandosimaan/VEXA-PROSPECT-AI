-- Vexa Prospect AI — 016 Bot de WhatsApp (docs/BOT_WHATSAPP.md). Tudo começa desligado.

-- Configuração única (linha singleton)
create table public.bot_settings (
  id                boolean primary key default true check (id),
  replies_enabled   boolean not null default false,
  outreach_enabled  boolean not null default false,
  min_score         integer not null default 45 check (min_score between 0 and 100),
  daily_limit       integer not null default 40 check (daily_limit between 1 and 200),
  owner_phone       text check (owner_phone is null or owner_phone ~ '^55[0-9]{10,11}$'),
  enabled_by        uuid references public.profiles (id) on delete set null,
  warmup_started_on date,
  paused_reason     text,
  paused_at         timestamptz,
  next_outbound_at  timestamptz,
  updated_at        timestamptz not null default now()
);
create trigger bot_settings_updated_at before update on public.bot_settings
  for each row execute function public.set_updated_at();
insert into public.bot_settings default values;

-- Conversas e mensagens
create table public.conversations (
  id               uuid primary key default gen_random_uuid(),
  company_id       uuid references public.companies (id) on delete set null,
  phone            text not null unique check (phone ~ '^[0-9]{10,15}$'),
  status           text not null default 'bot' check (status in ('bot', 'human', 'closed', 'opted_out')),
  handoff_reason   text,
  summary          text,
  interest         text check (interest is null or interest in ('none', 'low', 'medium', 'high')),
  last_inbound_at  timestamptz,
  last_outbound_at timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index conversations_company_idx on public.conversations (company_id);
create index conversations_status_idx on public.conversations (status, last_inbound_at desc);
create trigger conversations_updated_at before update on public.conversations
  for each row execute function public.set_updated_at();

create table public.conversation_messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  direction       text not null check (direction in ('inbound', 'outbound')),
  kind            text not null default 'text' check (kind in ('text', 'audio', 'image', 'other')),
  content         text,
  external_id     text unique,
  processed       boolean not null default false,
  sent_by         text not null default 'bot' check (sent_by in ('bot', 'contact', 'human')),
  ai_log_id       uuid references public.ai_logs (id) on delete set null,
  created_at      timestamptz not null default now()
);
create index conversation_messages_conv_idx on public.conversation_messages (conversation_id, created_at);
create index conversation_messages_pending_idx on public.conversation_messages (conversation_id) where direction = 'inbound' and not processed;
create index conversation_messages_ai_log_idx on public.conversation_messages (ai_log_id);

-- Abordagem aprovada pela regra automática do bot (approved_by = admin que ligou os envios)
alter table public.outreach_messages add column auto_approved boolean not null default false;

-- RLS: usuários ativos leem; só admin altera configuração; conversa pode ser assumida/devolvida por usuário ativo.
alter table public.bot_settings enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_messages enable row level security;

create policy bot_settings_select on public.bot_settings for select to authenticated using ((select private.is_active_user()));
create policy bot_settings_update on public.bot_settings for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy conversations_select on public.conversations for select to authenticated using ((select private.is_active_user()));
create policy conversations_update on public.conversations for update to authenticated
  using ((select private.is_active_user())) with check ((select private.is_active_user()));
create policy conversation_messages_select on public.conversation_messages for select to authenticated using ((select private.is_active_user()));

grant select, update on public.bot_settings to authenticated;
grant select, update on public.conversations to authenticated;
grant select on public.conversation_messages to authenticated;
