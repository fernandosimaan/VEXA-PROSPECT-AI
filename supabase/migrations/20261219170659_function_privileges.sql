-- Vexa Prospect AI — 018 Higiene de permissões (auditoria, item 6): visitante sem login (anon) não executa funções.
-- normalize_* continuam liberadas para usuários logados e servidor (usadas pelos gatilhos de empresas).
grant execute on function public.normalize_domain(text) to authenticated, service_role;
grant execute on function public.normalize_phone(text) to authenticated, service_role;
revoke execute on function public.normalize_domain(text) from public, anon;
revoke execute on function public.normalize_phone(text) from public, anon;

-- Funções de gatilho: o Postgres não confere EXECUTE ao disparar o gatilho; ninguém precisa chamá-las direto.
revoke execute on function public.set_updated_at() from public, anon;
revoke execute on function public.companies_normalize() from public, anon;
revoke execute on function public.audits_set_version() from public, anon;
revoke execute on function public.deals_stage_fields() from public, anon;
revoke execute on function public.ensure_company_consistency() from public, anon;
revoke execute on function public.tasks_status_fields() from public, anon;
revoke execute on function public.outreach_guard() from public, anon;
