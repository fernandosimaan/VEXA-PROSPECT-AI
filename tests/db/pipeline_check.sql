-- Etapa 5: oportunidade → tarefa → proposta, como usuário comercial. Termina em erro proposital (rollback).
do $$
declare
  s uuid := '00000000-0000-4000-8000-0000000000b1';
  comp uuid; comp2 uuid; d uuid; t uuid; st text; pv numeric; n int; ok int := 0;
  before text[] := array['new_lead','analyzing','qualified','outreach_ready','contacted','replied','meeting_scheduled','meeting_done'];
begin
  if not exists (select 1 from pg_constraint where conname = 'tasks_assigned_to_fkey') then raise exception 'FALHA: fkey tasks_assigned_to_fkey ausente'; end if; ok := ok + 1;
  insert into auth.users (id, email, aud, role) values (s, 'teste.sales@vexa.invalid', 'authenticated', 'authenticated');
  perform set_config('request.jwt.claims', json_build_object('sub', s, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.companies (name) values ('TESTE Pipeline') returning id into comp;
  insert into public.companies (name) values ('TESTE Outra') returning id into comp2;
  insert into public.deals (company_id, estimated_value, responsible_user) values (comp, 2500, s) returning id into d; ok := ok + 1;
  update public.deals set stage = 'contacted' where id = d;
  if (select stage from public.deals where id = d) <> 'contacted' then raise exception 'FALHA mover'; end if; ok := ok + 1;
  insert into public.tasks (deal_id, title, priority, due_date, assigned_to) values (d, 'TESTE ligar', 'high', now() - interval '1 day', s) returning id into t;
  if (select company_id from public.tasks where id = t) <> comp then raise exception 'FALHA herança'; end if; ok := ok + 1;
  update public.tasks set status = 'done' where id = t;
  update public.tasks set status = 'pending' where id = t;
  if (select completed_at from public.tasks where id = t) is not null then raise exception 'FALHA reabrir'; end if; ok := ok + 1;
  insert into public.proposals (company_id, deal_id, value, status, sent_at) values (comp, d, 3000, 'sent', now());
  update public.deals set proposal_value = 3000 where id = d;
  update public.deals set stage = 'proposal_sent' where id = d and stage = any(before);
  select stage, proposal_value into st, pv from public.deals where id = d;
  if st <> 'proposal_sent' or pv <> 3000 then raise exception 'FALHA sync proposta: % %', st, pv; end if; ok := ok + 1;
  update public.deals set stage = 'negotiation' where id = d;
  update public.deals set stage = 'proposal_sent' where id = d and stage = any(before);
  if (select stage from public.deals where id = d) <> 'negotiation' then raise exception 'FALHA regressão'; end if; ok := ok + 1;
  begin insert into public.proposals (company_id, deal_id, value) values (comp2, d, 1); raise exception 'FALHA coerência';
  exception when check_violation then ok := ok + 1; end;
  update public.deals set stage = 'won' where id = d;
  if (public.dashboard_metrics()->>'closed_revenue')::numeric < 3000 then raise exception 'FALHA receita'; end if; ok := ok + 1;
  update public.deals set archived_at = now() where id = d;
  delete from public.deals where id = d; get diagnostics n = row_count;
  if n <> 0 then raise exception 'FALHA sales excluiu'; end if; ok := ok + 1;
  if (select count(*) from public.activity_log where company_id = comp and action = 'stage_change') < 4 then raise exception 'FALHA histórico etapas'; end if;
  if not exists (select 1 from public.activity_log where entity_type = 'proposals' and company_id = comp) then raise exception 'FALHA histórico proposta'; end if; ok := ok + 1;
  raise exception 'PIPELINE_OK: % verificações (transação desfeita)', ok;
end $$;
