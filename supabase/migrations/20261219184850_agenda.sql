-- Vexa Prospect AI — 017 Agenda de reuniões (Etapa 13, docs/AGENDA.md). Horários em America/Sao_Paulo (UTC-3, sem horário de verão).

-- Regras (linha única)
create table public.agenda_settings (
  id                boolean primary key default true check (id),
  meeting_minutes   integer not null default 30 check (meeting_minutes between 15 and 120),
  buffer_minutes    integer not null default 15 check (buffer_minutes between 0 and 60),
  min_notice_hours  integer not null default 3 check (min_notice_hours between 0 and 72),
  horizon_days      integer not null default 14 check (horizon_days between 1 and 60),
  updated_at        timestamptz not null default now()
);
create trigger agenda_settings_updated_at before update on public.agenda_settings
  for each row execute function public.set_updated_at();
insert into public.agenda_settings default values;

-- Horários semanais em que a equipe atende (0 = domingo … 6 = sábado)
create table public.agenda_availability (
  id          uuid primary key default gen_random_uuid(),
  weekday     smallint not null check (weekday between 0 and 6),
  start_time  time not null,
  end_time    time not null,
  created_at  timestamptz not null default now(),
  check (end_time > start_time),
  unique (weekday, start_time)
);
insert into public.agenda_availability (weekday, start_time, end_time)
select d, t.s, t.e from generate_series(1, 5) d, (values ('09:00'::time, '12:00'::time), ('14:00'::time, '18:00'::time)) t(s, e);

-- Bloqueios (feriado, viagem…)
create table public.agenda_blocks (
  id          uuid primary key default gen_random_uuid(),
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  reason      text check (char_length(reason) <= 200),
  created_by  uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index agenda_blocks_range_idx on public.agenda_blocks (ends_at);

-- Reuniões. A exclusão impede, no próprio banco, duas reuniões ativas no mesmo horário (corrida entre clientes).
create table public.meetings (
  id                uuid primary key default gen_random_uuid(),
  company_id        uuid references public.companies (id) on delete set null,
  conversation_id   uuid references public.conversations (id) on delete set null,
  contact_name      text check (char_length(contact_name) <= 120),
  phone             text check (phone is null or phone ~ '^[0-9]{10,15}$'),
  title             text not null check (char_length(title) between 1 and 200),
  notes             text check (char_length(notes) <= 2000),
  starts_at         timestamptz not null,
  ends_at           timestamptz not null,
  status            text not null default 'scheduled' check (status in ('scheduled', 'cancelled', 'done', 'no_show')),
  source            text not null default 'user' check (source in ('user', 'bot')),
  google_event_id   text,
  meet_link         text,
  reminder_sent_at  timestamptz,
  cancelled_at      timestamptz,
  created_by        uuid references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (ends_at > starts_at),
  constraint meetings_no_overlap exclude using gist (tstzrange(starts_at, ends_at) with &&) where (status = 'scheduled')
);
create index meetings_starts_idx on public.meetings (starts_at);
create index meetings_company_idx on public.meetings (company_id);
create index meetings_conversation_idx on public.meetings (conversation_id);
create trigger meetings_updated_at before update on public.meetings
  for each row execute function public.set_updated_at();

-- Credenciais do Google Agenda: somente o servidor (service_role). Token cifrado pela aplicação (AES-256-GCM).
create table public.google_credentials (
  id                   boolean primary key default true check (id),
  email                text,
  refresh_token_enc    text not null,
  scopes               text,
  connected_by         uuid references public.profiles (id) on delete set null,
  connected_at         timestamptz not null default now()
);

-- RLS
alter table public.agenda_settings enable row level security;
alter table public.agenda_availability enable row level security;
alter table public.agenda_blocks enable row level security;
alter table public.meetings enable row level security;
alter table public.google_credentials enable row level security; -- sem políticas: usuários não leem

create policy agenda_settings_select on public.agenda_settings for select to authenticated using ((select private.is_active_user()));
create policy agenda_settings_update on public.agenda_settings for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy agenda_availability_select on public.agenda_availability for select to authenticated using ((select private.is_active_user()));
create policy agenda_availability_insert on public.agenda_availability for insert to authenticated with check ((select private.is_admin()));
create policy agenda_availability_delete on public.agenda_availability for delete to authenticated using ((select private.is_admin()));
create policy agenda_blocks_select on public.agenda_blocks for select to authenticated using ((select private.is_active_user()));
create policy agenda_blocks_insert on public.agenda_blocks for insert to authenticated
  with check ((select private.is_active_user()) and created_by = (select auth.uid()));
create policy agenda_blocks_delete on public.agenda_blocks for delete to authenticated using ((select private.is_active_user()));
create policy meetings_select on public.meetings for select to authenticated using ((select private.is_active_user()));
create policy meetings_update on public.meetings for update to authenticated
  using ((select private.is_active_user())) with check ((select private.is_active_user()));
-- inserção de reuniões só pelo servidor (precisa criar o evento no Google junto)

grant select, update on public.agenda_settings to authenticated;
grant select, insert, delete on public.agenda_availability to authenticated;
grant select, insert, delete on public.agenda_blocks to authenticated;
grant select, update on public.meetings to authenticated;
grant select, insert, update, delete on public.agenda_settings, public.agenda_availability, public.agenda_blocks, public.meetings, public.google_credentials to service_role;
revoke all on public.google_credentials from anon, authenticated;
revoke all on public.agenda_settings, public.agenda_availability, public.agenda_blocks, public.meetings from anon;
