-- Segurança: usuários da API só alteram, em conversas e reuniões, as colunas que as telas usam.
-- Evita que alguém mude por fora (API direta) o telefone de uma conversa ou o link do Meet que o bot envia ao cliente.
revoke update on public.conversations from authenticated;
grant update (status, handoff_reason) on public.conversations to authenticated;
revoke update on public.meetings from authenticated;
grant update (status) on public.meetings to authenticated;
