-- Pausa automática do bot quando alguém da equipe responde (pelo celular, no número do bot, ou pelo CRM).
-- conversations.bot_paused_until: até quando o bot fica quieto; cada nova mensagem da equipe empurra o prazo.
-- Vencido o prazo sem mensagem da equipe, o bot volta sozinho (e responde quem estiver esperando).
-- bot_settings.human_pause_hours: tamanho da pausa (padrão 2 h, de 1 a 72 h).
alter table public.conversations add column bot_paused_until timestamptz;
create index conversations_paused_idx on public.conversations (bot_paused_until) where bot_paused_until is not null;
comment on column public.conversations.bot_paused_until is 'Bot pausado até este instante porque a equipe respondeu; null = sem prazo (ou bot ativo).';

alter table public.bot_settings add column human_pause_hours integer not null default 2 check (human_pause_hours between 1 and 72);
comment on column public.bot_settings.human_pause_hours is 'Horas sem mensagem da equipe para o bot voltar sozinho numa conversa.';

-- "Assumir", "Devolver ao bot" e "Encerrar" no CRM limpam o prazo: a coluna entra no UPDATE por coluna dos usuários.
grant update (bot_paused_until) on public.conversations to authenticated;
