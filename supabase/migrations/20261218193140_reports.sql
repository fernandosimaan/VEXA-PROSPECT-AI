-- Vexa Prospect AI — 015 Follow-up e relatórios.
-- Funções SECURITY INVOKER (RLS aplica). Regras e definições em docs/PROJECT.md (Indicadores) e DECISIONS D-051+.

-- Tarefas criadas a partir de sugestões: chave evita duplicar enquanto pendente
alter table public.tasks add column suggestion_key text check (suggestion_key is null or length(suggestion_key) <= 120);
create unique index tasks_suggestion_pending_uidx on public.tasks (suggestion_key) where status = 'pending' and suggestion_key is not null;

-- Etapas alcançadas por oportunidade (atual + histórico de mudanças)
create or replace function public.deal_reached_stages()
returns table (deal_id uuid, company_id uuid, stage text)
language sql stable security invoker set search_path = '' as $$
  select d.id, d.company_id, d.stage from public.deals d where d.archived_at is null
  union
  select d.id, d.company_id, coalesce(l.changes -> 'stage' ->> 'new', l.changes ->> 'stage')
  from public.activity_log l
  join public.deals d on d.id = l.entity_id and d.archived_at is null
  where l.entity_type = 'deals' and l.action in ('insert', 'stage_change')
    and coalesce(l.changes -> 'stage' ->> 'new', l.changes ->> 'stage') is not null;
$$;

-- Sugestões de acompanhamento (regras fixas, sem IA). Exclui "não contatar", arquivadas e o que já virou tarefa pendente.
create or replace function public.followup_suggestions()
returns table (key text, kind text, priority text, title text, detail text, company_id uuid, company_name text, deal_id uuid, days integer)
language sql stable security invoker set search_path = '' as $$
  with last_move as (
    select d.id, d.company_id, d.stage,
           greatest(d.created_at, coalesce(max(l.created_at), d.created_at)) as moved_at
    from public.deals d
    left join public.activity_log l on l.entity_type = 'deals' and l.entity_id = d.id and l.action = 'stage_change'
    where d.archived_at is null and d.stage not in ('won', 'lost')
    group by d.id
  ),
  s as (
    -- 1. Abordagem enviada sem resposta há 3+ dias
    select 'no_reply:' || o.id as key, 'no_reply' as kind,
           case when now() - o.sent_at >= interval '7 days' then 'high' else 'medium' end as priority,
           'Follow-up: sem resposta à abordagem' as title,
           'Enviada há ' || extract(day from now() - o.sent_at)::int || ' dias por ' || o.channel || '.' as detail,
           o.company_id, o.deal_id, extract(day from now() - o.sent_at)::int as days
    from public.outreach_messages o
    where o.status = 'sent' and o.sent_at <= now() - interval '3 days'
      and not exists (select 1 from public.interactions i where i.company_id = o.company_id and i.direction = 'inbound' and i.created_at > o.sent_at)
      and not exists (select 1 from public.deals d where d.company_id = o.company_id and d.archived_at is null
                      and d.stage in ('replied', 'meeting_scheduled', 'meeting_done', 'proposal_sent', 'negotiation', 'won', 'lost'))
    union all
    -- 2. Oportunidade parada na etapa além do prazo
    select 'stalled:' || m.id || ':' || m.stage, 'stalled',
           case when now() - m.moved_at >= interval '14 days' then 'high' else 'medium' end,
           'Oportunidade parada',
           'Na mesma etapa há ' || extract(day from now() - m.moved_at)::int || ' dias.',
           m.company_id, m.id, extract(day from now() - m.moved_at)::int
    from last_move m
    where now() - m.moved_at > (case m.stage
      when 'new_lead' then interval '7 days' when 'analyzing' then interval '7 days' when 'qualified' then interval '5 days'
      when 'outreach_ready' then interval '3 days' when 'contacted' then interval '5 days' when 'replied' then interval '2 days'
      when 'meeting_scheduled' then interval '7 days' when 'meeting_done' then interval '3 days'
      when 'proposal_sent' then interval '5 days' else interval '7 days' end)
    union all
    -- 3. Rascunho esperando aprovação há 2+ dias
    select 'draft:' || o.id, 'draft_waiting', 'low', 'Revisar rascunho de abordagem',
           'Criado há ' || extract(day from now() - o.created_at)::int || ' dias.', o.company_id, o.deal_id, extract(day from now() - o.created_at)::int
    from public.outreach_messages o
    where o.status = 'draft' and o.created_at <= now() - interval '2 days'
    union all
    -- 4. Proposta enviada sem retorno (5+ dias) ou vencendo em até 3 dias
    select 'proposal:' || p.id, 'proposal',
           case when p.valid_until is not null and p.valid_until <= (now() at time zone 'America/Sao_Paulo')::date + 3 then 'high' else 'medium' end,
           case when p.valid_until is not null and p.valid_until < (now() at time zone 'America/Sao_Paulo')::date then 'Proposta vencida sem resposta'
                when p.valid_until is not null and p.valid_until <= (now() at time zone 'America/Sao_Paulo')::date + 3 then 'Proposta vence em breve'
                else 'Proposta sem retorno' end,
           'Enviada há ' || extract(day from now() - p.sent_at)::int || ' dias' || coalesce(' · válida até ' || to_char(p.valid_until, 'DD/MM'), '') || '.',
           p.company_id, p.deal_id, extract(day from now() - p.sent_at)::int
    from public.proposals p
    where p.status = 'sent' and p.sent_at is not null
      and (p.sent_at <= now() - interval '5 days' or (p.valid_until is not null and p.valid_until <= (now() at time zone 'America/Sao_Paulo')::date + 3))
    union all
    -- 5. Lead quente (nota ≥ 70) sem nenhuma abordagem
    select 'hot:' || c.id, 'hot_lead', 'medium', 'Lead quente sem abordagem',
           'Nota ' || c.lead_score || '. Gere a abordagem (SDR).', c.id, null::uuid, extract(day from now() - c.scored_at)::int
    from public.companies c
    where c.lead_score >= 70 and c.archived_at is null and not c.do_not_contact
      and not exists (select 1 from public.outreach_messages o where o.company_id = c.id)
  )
  select s.key, s.kind, s.priority, s.title, s.detail, s.company_id, c.name, s.deal_id, s.days
  from s
  join public.companies c on c.id = s.company_id
  where c.archived_at is null and not c.do_not_contact
    and not exists (select 1 from public.tasks t where t.suggestion_key = s.key and t.status = 'pending')
  order by case s.priority when 'high' then 0 when 'medium' then 1 else 2 end, s.days desc nulls last;
$$;

-- Relatório geral do período [p_from, agora]. Uma chamada, tudo em JSON.
create or replace function public.report_overview(p_from timestamptz)
returns jsonb
language sql stable security invoker set search_path = '' as $$
  with co as (select id, lead_score from public.companies where created_at >= p_from),
  reached as (select r.company_id, r.stage from public.deal_reached_stages() r join co on co.id = r.company_id),
  funnel as (
    select
      (select count(*) from co) as found,
      (select count(*) from co where exists (select 1 from public.audits a where a.company_id = co.id)) as analyzed,
      (select count(*) from co where lead_score >= 70) as hot,
      (select count(*) from co where exists (select 1 from public.outreach_messages o where o.company_id = co.id and o.status = 'sent')) as approached,
      (select count(*) from co where exists (select 1 from public.interactions i where i.company_id = co.id and i.direction = 'inbound')
                                  or exists (select 1 from reached r where r.company_id = co.id and r.stage in ('replied', 'meeting_scheduled', 'meeting_done', 'proposal_sent', 'negotiation', 'won'))) as replied,
      (select count(*) from co where exists (select 1 from reached r where r.company_id = co.id and r.stage in ('meeting_scheduled', 'meeting_done', 'proposal_sent', 'negotiation', 'won'))) as meeting,
      (select count(*) from co where exists (select 1 from reached r where r.company_id = co.id and r.stage in ('proposal_sent', 'negotiation', 'won'))
                                  or exists (select 1 from public.proposals p where p.company_id = co.id and p.status in ('sent', 'accepted', 'rejected', 'expired'))) as proposal,
      (select count(*) from co where exists (select 1 from public.deals d where d.company_id = co.id and d.stage = 'won' and d.archived_at is null)) as won
  ),
  closed as (
    select d.*, coalesce(d.proposal_value, d.estimated_value, 0) as amount
    from public.deals d where d.archived_at is null and d.stage in ('won', 'lost') and d.closed_at >= p_from
  ),
  sales as (
    select count(*) filter (where stage = 'won') as won,
           count(*) filter (where stage = 'lost') as lost,
           coalesce(sum(amount) filter (where stage = 'won'), 0) as revenue,
           round(avg(amount) filter (where stage = 'won'), 2) as avg_ticket,
           round(avg(extract(epoch from closed_at - created_at) / 86400) filter (where stage = 'won'), 1) as avg_cycle_days
    from closed
  )
  select jsonb_build_object(
    'from', p_from,
    'funnel', (select to_jsonb(funnel) from funnel),
    'sales', (select to_jsonb(sales) || jsonb_build_object(
        'win_rate', case when won + lost > 0 then round(won::numeric * 100 / (won + lost), 1) end) from sales),
    'lost_reasons', coalesce((select jsonb_agg(x) from (
        select coalesce(nullif(btrim(lost_reason), ''), 'Sem motivo') as reason, count(*) as n
        from closed where stage = 'lost' group by 1 order by 2 desc limit 5) x), '[]'::jsonb),
    'by_user', coalesce((select jsonb_agg(x) from (
        select coalesce(p.full_name, p.email, 'Sem responsável') as name,
               count(*) filter (where c.stage = 'won') as won, count(*) filter (where c.stage = 'lost') as lost,
               coalesce(sum(c.amount) filter (where c.stage = 'won'), 0) as revenue
        from closed c left join public.profiles p on p.id = c.responsible_user group by 1 order by 4 desc) x), '[]'::jsonb),
    'proposals', (select jsonb_build_object(
        'sent', count(*) filter (where status in ('sent', 'accepted', 'rejected', 'expired')),
        'accepted', count(*) filter (where status = 'accepted'),
        'accepted_value', coalesce(sum(value) filter (where status = 'accepted'), 0))
      from public.proposals where coalesce(sent_at, created_at) >= p_from),
    'pipeline_open', (select jsonb_build_object('count', count(*), 'value', coalesce(sum(coalesce(proposal_value, estimated_value, 0)), 0))
      from public.deals where archived_at is null and stage not in ('won', 'lost')),
    'ai', (select jsonb_build_object(
        'cost', coalesce(sum(estimated_cost), 0), 'calls', count(*),
        'errors', count(*) filter (where status = 'error'),
        'by_task', coalesce((select jsonb_object_agg(task_type, c) from (
            select task_type, round(sum(estimated_cost), 6) as c from public.ai_logs where created_at >= p_from group by 1) t), '{}'::jsonb))
      from public.ai_logs where created_at >= p_from),
    'ai_monthly', coalesce((select jsonb_agg(x order by x.month) from (
        select to_char(date_trunc('month', created_at at time zone 'America/Sao_Paulo'), 'YYYY-MM') as month,
               round(sum(estimated_cost), 6) as cost, count(*) as calls
        from public.ai_logs where created_at >= date_trunc('month', now()) - interval '5 months' group by 1) x), '[]'::jsonb),
    'campaigns', coalesce((select jsonb_agg(x order by x.created_at desc) from (
        select ca.id, ca.name, ca.created_at,
               count(cl.company_id) as found,
               count(cl.company_id) filter (where cp.lead_score is not null) as analyzed,
               round(avg(cp.lead_score), 1) as avg_score,
               count(cl.company_id) filter (where cp.lead_score >= 70) as hot,
               count(cl.company_id) filter (where exists (select 1 from public.outreach_messages o where o.company_id = cl.company_id and o.status = 'sent')) as approached,
               count(cl.company_id) filter (where exists (select 1 from public.interactions i where i.company_id = cl.company_id and i.direction = 'inbound')) as replied,
               count(cl.company_id) filter (where exists (select 1 from public.deals d where d.company_id = cl.company_id and d.stage = 'won' and d.archived_at is null)) as won
        from public.campaigns ca
        left join public.campaign_leads cl on cl.campaign_id = ca.id
        left join public.companies cp on cp.id = cl.company_id
        where ca.created_at >= p_from or exists (select 1 from public.campaign_leads x where x.campaign_id = ca.id and x.created_at >= p_from)
        group by ca.id) x), '[]'::jsonb),
    'generated_at', now()
  );
$$;

revoke execute on function public.deal_reached_stages() from public, anon;
revoke execute on function public.followup_suggestions() from public, anon;
revoke execute on function public.report_overview(timestamptz) from public, anon;
grant execute on function public.deal_reached_stages() to authenticated, service_role;
grant execute on function public.followup_suggestions() to authenticated, service_role;
grant execute on function public.report_overview(timestamptz) to authenticated, service_role;
