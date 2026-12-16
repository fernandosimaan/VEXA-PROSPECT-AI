-- Verifica public.dashboard_metrics() com dados controlados. Termina em erro proposital (rollback).
do $$
declare
  s uuid := '00000000-0000-4000-8000-0000000000b1';
  i uuid := '00000000-0000-4000-8000-0000000000c1';
  c1 uuid; c2 uuid; c3 uuid; d1 uuid; d2 uuid; d3 uuid; m jsonb;
begin
  insert into auth.users (id, email, aud, role) values
    (s, 'teste.sales@vexa.invalid', 'authenticated', 'authenticated'),
    (i, 'teste.inativo@vexa.invalid', 'authenticated', 'authenticated');
  update public.profiles set active = false where id = i;
  perform set_config('request.jwt.claims', json_build_object('sub', s, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  insert into public.companies (name, status) values ('TESTE A', 'new') returning id into c1;
  insert into public.companies (name, status) values ('TESTE B', 'qualified') returning id into c2;
  insert into public.companies (name, status, do_not_contact) values ('TESTE C', 'new', true) returning id into c3;
  insert into public.companies (name, status) values ('TESTE D', 'client');
  insert into public.companies (name, status, archived_at) values ('TESTE E', 'new', now());
  insert into public.deals (company_id, estimated_value) values (c1, 1000) returning id into d1;          -- aberto 1000
  insert into public.deals (company_id, estimated_value, proposal_value) values (c2, 2000, 2500) returning id into d2; -- aberto 2500
  insert into public.deals (company_id, estimated_value, stage) values (c3, 3000, 'won') returning id into d3;        -- ganho 3000
  insert into public.deals (company_id, estimated_value, stage) values (c1, 9999, 'lost');
  insert into public.deals (company_id, estimated_value, archived_at) values (c1, 7777, now());          -- arquivado: fora
  insert into public.tasks (company_id, title) values (c1, 't1');
  insert into public.tasks (company_id, title, due_date) values (c1, 't2', now() - interval '1 day');  -- atrasada
  insert into public.tasks (company_id, title, status) values (c1, 't3', 'done');
  insert into public.proposals (company_id, value, status) values (c1, 100, 'draft');
  insert into public.proposals (company_id, value, status) values (c2, 200, 'sent');
  insert into public.proposals (company_id, value, status) values (c2, 999, 'accepted');

  m := public.dashboard_metrics();
  if (m->>'total_companies')::int <> 4 then raise exception 'FALHA total_companies=%', m->>'total_companies'; end if;
  if (m->>'active_leads')::int <> 2 then raise exception 'FALHA active_leads=%', m->>'active_leads'; end if;
  if (m->>'open_deals')::int <> 2 then raise exception 'FALHA open_deals=%', m->>'open_deals'; end if;
  if (m->>'open_deals_value')::numeric <> 3500 then raise exception 'FALHA open_deals_value=%', m->>'open_deals_value'; end if;
  if (m->>'pending_tasks')::int <> 2 then raise exception 'FALHA pending_tasks'; end if;
  if (m->>'overdue_tasks')::int <> 1 then raise exception 'FALHA overdue_tasks'; end if;
  if (m->>'open_proposals')::int <> 2 then raise exception 'FALHA open_proposals'; end if;
  if (m->>'open_proposals_value')::numeric <> 300 then raise exception 'FALHA open_proposals_value'; end if;
  if (m->>'won_deals')::int <> 1 then raise exception 'FALHA won_deals'; end if;
  if (m->>'closed_revenue')::numeric <> 3000 then raise exception 'FALHA closed_revenue=%', m->>'closed_revenue'; end if;

  -- RLS: usuário inativo vê zero em tudo
  perform set_config('request.jwt.claims', json_build_object('sub', i, 'role', 'authenticated')::text, true);
  m := public.dashboard_metrics();
  if (m->>'total_companies')::int <> 0 or (m->>'closed_revenue')::numeric <> 0 then raise exception 'FALHA RLS inativo: %', m; end if;

  -- anon não executa
  execute 'set local role anon';
  begin perform public.dashboard_metrics(); raise exception 'FALHA anon executou';
  exception when insufficient_privilege then null; end;

  raise exception 'METRICAS_OK: 10 indicadores corretos, RLS (inativo=0) e anon bloqueado';
end $$;
