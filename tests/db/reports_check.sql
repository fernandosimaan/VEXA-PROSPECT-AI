-- Verifica os cálculos de followup_suggestions() e report_overview() com dados controlados. Rollback proposital.
do $$
declare
  a uuid := '00000000-0000-4000-8000-0000000000a1';
  c1 uuid; c2 uuid; c3 uuid; c4 uuid; c5 uuid; c6 uuid; d1 uuid; d2 uuid; d3 uuid; k uuid; o uuid;
  r jsonb; n int; keys text[];
begin
  insert into auth.users (id, email, aud, role) values (a, 'teste.admin@vexa.invalid', 'authenticated', 'authenticated');
  update public.profiles set role = 'admin', full_name = 'Admin Teste' where id = a;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);

  -- só os dados deste teste entram nos números: arquiva o resto (rollback no fim)
  update public.companies set archived_at = now() where archived_at is null;
  delete from public.ai_logs;

  insert into public.companies (name) values ('R1') returning id into c1;
  insert into public.companies (name) values ('R2') returning id into c2;
  insert into public.companies (name) values ('R3') returning id into c3;
  insert into public.companies (name) values ('R4') returning id into c4;
  insert into public.companies (name, do_not_contact) values ('R5', true) returning id into c5;
  insert into public.companies (name) values ('R6') returning id into c6;
  update public.companies set lead_score = 80, scored_at = now() where id = c1;
  update public.companies set lead_score = 75, scored_at = now() where id = c2;
  update public.companies set lead_score = 30, scored_at = now() where id = c3;
  update public.companies set lead_score = 90, scored_at = now() where id = c5;
  insert into public.audits (company_id, summary) select x, 's' from unnest(array[c1, c2, c3, c5]) x;

  -- C1: abordada há 10 dias, respondeu, ganhou (1000)
  insert into public.outreach_messages (company_id, channel, content) values (c1, 'whatsapp', 'oi') returning id into o;
  update public.outreach_messages set status = 'approved' where id = o;
  update public.outreach_messages set status = 'sent', sent_at = now() - interval '10 days' where id = o;
  insert into public.interactions (company_id, channel, direction, content) values (c1, 'whatsapp', 'inbound', 'tenho interesse');
  insert into public.deals (company_id, estimated_value) values (c1, 1000) returning id into d1;
  update public.deals set stage = 'replied' where id = d1;
  update public.deals set stage = 'meeting_scheduled' where id = d1;
  update public.deals set stage = 'proposal_sent' where id = d1;
  update public.deals set stage = 'won' where id = d1;
  insert into public.proposals (company_id, deal_id, value, status, sent_at) values (c1, d1, 1000, 'accepted', now() - interval '6 days');

  -- C3: perdida por preço (500), proposta enviada há 6 dias sem retorno, rascunho parado há 3 dias
  insert into public.deals (company_id, estimated_value) values (c3, 500) returning id into d2;
  update public.deals set stage = 'lost', lost_reason = 'Preço' where id = d2;
  insert into public.proposals (company_id, value, status, sent_at) values (c3, 800, 'sent', now() - interval '6 days');
  insert into public.outreach_messages (company_id, channel, content) values (c3, 'email', 'x') returning id into o;
  update public.outreach_messages set created_at = now() - interval '3 days' where id = o;

  -- C6: abordada há 4 dias sem resposta; oportunidade em "contato realizado" desde 10 dias
  insert into public.outreach_messages (company_id, channel, content) values (c6, 'whatsapp', 'oi') returning id into o;
  update public.outreach_messages set status = 'approved' where id = o;
  update public.outreach_messages set status = 'sent', sent_at = now() - interval '4 days' where id = o;
  insert into public.deals (company_id, stage) values (c6, 'contacted') returning id into d3;
  update public.deals set created_at = now() - interval '10 days' where id = d3;
  delete from public.activity_log where entity_id = d3;

  insert into public.ai_logs (provider, model, task_type, estimated_cost, status) values ('anthropic', 'm', 'audit', 0.5, 'success'), ('anthropic', 'm', 'sdr_draft', 0.25, 'error');
  insert into public.campaigns (name) values ('K') returning id into k;
  insert into public.campaign_leads (campaign_id, company_id) select k, x from unnest(array[c1, c2, c3]) x;

  execute 'set local role authenticated';

  -- Sugestões
  select array_agg(kind order by kind) into keys from public.followup_suggestions();
  if keys is distinct from array['draft_waiting', 'hot_lead', 'no_reply', 'proposal', 'stalled'] then raise exception 'FALHA sugestões: %', keys; end if;
  if exists (select 1 from public.followup_suggestions() where company_id in (c1, c5)) then raise exception 'FALHA sugeriu C1 (respondeu) ou C5 (não contatar)'; end if;
  insert into public.tasks (title, company_id, suggestion_key) values ('Gerar abordagem', c2, 'hot:' || c2);
  select count(*) into n from public.followup_suggestions();
  if n <> 4 then raise exception 'FALHA tarefa pendente não escondeu a sugestão (%)', n; end if;
  begin insert into public.tasks (title, company_id, suggestion_key) values ('dup', c2, 'hot:' || c2); raise exception 'FALHA duplicou tarefa';
  exception when unique_violation then null; end;

  -- Relatório
  r := public.report_overview(now() - interval '30 days');
  if r -> 'funnel' <> '{"found":6,"analyzed":4,"hot":3,"approached":2,"replied":1,"meeting":1,"proposal":2,"won":1}'::jsonb then raise exception 'FALHA funil: %', r -> 'funnel'; end if;
  if (r -> 'sales' ->> 'won')::int <> 1 or (r -> 'sales' ->> 'lost')::int <> 1 or (r -> 'sales' ->> 'revenue')::numeric <> 1000
     or (r -> 'sales' ->> 'avg_ticket')::numeric <> 1000 or (r -> 'sales' ->> 'win_rate')::numeric <> 50.0 then raise exception 'FALHA vendas: %', r -> 'sales'; end if;
  if r -> 'lost_reasons' <> '[{"n": 1, "reason": "Preço"}]'::jsonb then raise exception 'FALHA motivos: %', r -> 'lost_reasons'; end if;
  if (r -> 'ai' ->> 'cost')::numeric <> 0.75 or (r -> 'ai' ->> 'calls')::int <> 2 or (r -> 'ai' ->> 'errors')::int <> 1 then raise exception 'FALHA IA: %', r -> 'ai'; end if;
  if (r -> 'proposals' ->> 'sent')::int <> 2 or (r -> 'proposals' ->> 'accepted')::int <> 1 then raise exception 'FALHA propostas: %', r -> 'proposals'; end if;
  select x into r from jsonb_array_elements(r -> 'campaigns') x where x ->> 'name' = 'K';
  if (r ->> 'found')::int <> 3 or (r ->> 'analyzed')::int <> 3 or (r ->> 'avg_score')::numeric <> 61.7 or (r ->> 'hot')::int <> 2
     or (r ->> 'approached')::int <> 1 or (r ->> 'replied')::int <> 1 or (r ->> 'won')::int <> 1 then raise exception 'FALHA campanha: %', r; end if;

  -- anon sem acesso
  execute 'set local role anon';
  begin perform public.report_overview(now()); raise exception 'FALHA anon';
  exception when insufficient_privilege then null; end;

  raise exception 'REPORTS_OK: 5 sugestões corretas (exclui respondida e não contatar), tarefa esconde sugestão e não duplica, funil, vendas, motivos, IA, propostas e campanha conferidos';
end $$;
