-- Vexa Prospect AI — 009 Indicadores do Dashboard.
-- SECURITY INVOKER: roda com as permissões do usuário (RLS aplica). Uma chamada, todos os números.
-- Definições documentadas em docs/PROJECT.md (Indicadores).

create or replace function public.dashboard_metrics()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'total_companies',  (select count(*) from public.companies where archived_at is null),
    'active_leads',     (select count(*) from public.companies
                          where archived_at is null and status in ('new', 'qualified') and not do_not_contact),
    'open_deals',       (select count(*) from public.deals
                          where archived_at is null and stage not in ('won', 'lost')),
    'open_deals_value', (select coalesce(sum(coalesce(proposal_value, estimated_value)), 0) from public.deals
                          where archived_at is null and stage not in ('won', 'lost')),
    'pending_tasks',    (select count(*) from public.tasks where status = 'pending'),
    'overdue_tasks',    (select count(*) from public.tasks where status = 'pending' and due_date < now()),
    'open_proposals',   (select count(*) from public.proposals where status in ('draft', 'sent')),
    'open_proposals_value', (select coalesce(sum(value), 0) from public.proposals where status in ('draft', 'sent')),
    'won_deals',        (select count(*) from public.deals where stage = 'won'),
    'closed_revenue',   (select coalesce(sum(coalesce(proposal_value, estimated_value, 0)), 0) from public.deals
                          where stage = 'won'),
    'generated_at',     now()
  );
$$;

comment on function public.dashboard_metrics() is 'Indicadores do Dashboard (security invoker; respeita RLS).';

revoke execute on function public.dashboard_metrics() from public, anon;
grant execute on function public.dashboard_metrics() to authenticated, service_role;
