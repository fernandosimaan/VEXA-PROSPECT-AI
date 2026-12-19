-- Retomada de contato quando o cliente para de responder (Etapa 13.3b).
alter table public.conversations
  add column followup_count   smallint not null default 0 check (followup_count between 0 and 10),
  add column last_followup_at timestamptz;
create index conversations_followup_idx on public.conversations (last_outbound_at) where status = 'bot';
