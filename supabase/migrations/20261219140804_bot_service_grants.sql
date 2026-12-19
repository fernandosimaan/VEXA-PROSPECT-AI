-- Vexa Prospect AI — 017 Permissões do servidor (service role) nas tabelas do bot. Projetos novos não concedem por padrão.
grant select, insert, update, delete on public.bot_settings to service_role;
grant select, insert, update, delete on public.conversations to service_role;
grant select, insert, update, delete on public.conversation_messages to service_role;
