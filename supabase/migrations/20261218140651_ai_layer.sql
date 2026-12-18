-- Vexa Prospect AI — 011 Camada de IA: autor nos logs, gravação pelo usuário da sessão e gasto por período.

alter table public.ai_logs
  add column created_by uuid references public.profiles (id) default auth.uid();
create index ai_logs_created_by_idx on public.ai_logs (created_by);

-- O servidor registra cada chamada de IA em nome do usuário logado (sem service role).
create policy ai_logs_insert on public.ai_logs
  for insert to authenticated
  with check ((select private.is_active_user()) and created_by = (select auth.uid()));
grant insert on public.ai_logs to authenticated;

-- Custo estimado (USD) do dia ou mês corrente, no fuso de Brasília. Base dos limites de orçamento.
create or replace function public.ai_spend(p_period text default 'month')
returns numeric
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(sum(estimated_cost), 0)::numeric(12, 6)
  from public.ai_logs
  where created_at >= (
    date_trunc(case when p_period = 'day' then 'day' else 'month' end, now() at time zone 'America/Sao_Paulo')
    at time zone 'America/Sao_Paulo');
$$;

revoke execute on function public.ai_spend(text) from public, anon;
grant execute on function public.ai_spend(text) to authenticated, service_role;
