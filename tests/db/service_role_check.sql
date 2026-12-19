-- Toda tabela de public precisa de SELECT/INSERT para service_role (API interna do n8n). Deve retornar 0 linhas.
select c.relname as tabela_sem_permissao
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
  and not (has_table_privilege('service_role', c.oid, 'SELECT') and has_table_privilege('service_role', c.oid, 'INSERT'));
