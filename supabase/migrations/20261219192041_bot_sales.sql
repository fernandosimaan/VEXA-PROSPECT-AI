-- Etapa 13.3 — bot vendedor: contagem de objeções, horários oferecidos e reunião marcada na conversa.
alter table public.conversations
  add column objection_count smallint not null default 0 check (objection_count between 0 and 10),
  add column offered_slots   jsonb check (offered_slots is null or jsonb_typeof(offered_slots) = 'array'),
  add column offered_at      timestamptz,
  add column meeting_id      uuid references public.meetings (id) on delete set null;
create index conversations_meeting_idx on public.conversations (meeting_id);
