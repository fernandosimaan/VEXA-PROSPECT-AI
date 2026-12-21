-- Retomada combinada: o cliente pediu para conversar mais adiante (ex.: "me chama em janeiro").
-- Até a data, o bot não manda retomadas; na data, retoma sozinho dentro da janela de envio (dias úteis, sem feriados).
-- Sem novos GRANTs: as colunas herdam o SELECT de authenticated e o acesso total de service_role (a tabela já os tem);
-- o UPDATE de authenticated continua restrito a status e handoff_reason (migration column_update_grants).
alter table public.conversations
  add column resume_at timestamptz,
  add column resume_note text check (resume_note is null or char_length(resume_note) <= 300);

create index conversations_resume_at_idx on public.conversations (resume_at) where resume_at is not null;

comment on column public.conversations.resume_at is 'Quando o bot retoma a conversa que o cliente adiou (combinado na conversa).';
comment on column public.conversations.resume_note is 'O que o cliente pediu (ex.: "início de janeiro") e um resumo curto.';
