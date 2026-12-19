-- Defesa em profundidade: usuários da API não precisam de TRUNCATE/TRIGGER/REFERENCES (TRUNCATE ignora RLS).
-- Tabelas criadas depois do hardening herdaram esses privilégios dos padrões do Supabase.
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;
alter default privileges for role postgres in schema public revoke truncate, trigger, references on tables from anon, authenticated;
