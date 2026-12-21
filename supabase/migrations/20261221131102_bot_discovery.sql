-- Descoberta do negócio na conversa do bot (padrão: entender o cliente antes de propor a reunião).
-- Guarda só o que o cliente contou: atendimento, volume, dor, impacto, ferramentas. Vai para as notas da reunião.
-- Sem novos GRANTs: herda o SELECT de authenticated e o acesso de service_role; o UPDATE pela API segue restrito
-- a status e handoff_reason (migration column_update_grants).
alter table public.conversations
  add column discovery jsonb not null default '{}'::jsonb
    check (jsonb_typeof(discovery) = 'object' and pg_column_size(discovery) <= 4000);

comment on column public.conversations.discovery is 'O que o cliente contou do negócio (atendimento, volume, dor, impacto, ferramentas).';
