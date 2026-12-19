-- Validação para SQL Editor / MCP (sem comandos psql). Mesmo conteúdo de validation.sql.
-- Sempre termina com erro proposital "VALIDACAO_OK" → a transação é desfeita, nada é gravado.
-- Se algo falhar, o erro começa com "FALHA:".
do $$
declare
  a uuid := '00000000-0000-4000-8000-0000000000a1';
  s uuid := '00000000-0000-4000-8000-0000000000b1';
  i uuid := '00000000-0000-4000-8000-0000000000c1';
  svc uuid; comp uuid; comp2 uuid; cont uuid; camp uuid; aud uuid; deal uuid; task uuid; msg uuid;
  n int; ok int := 0;
begin
  insert into auth.users (id, email, raw_user_meta_data, aud, role) values
    (a, 'teste.admin@vexa.invalid', '{"full_name":"Teste Admin"}', 'authenticated', 'authenticated'),
    (s, 'teste.sales@vexa.invalid', '{"full_name":"Teste Sales"}', 'authenticated', 'authenticated'),
    (i, 'teste.inativo@vexa.invalid', '{}', 'authenticated', 'authenticated');
  select count(*) into n from public.profiles where id in (a, s, i);
  if n <> 3 then raise exception 'FALHA: trigger de profile'; end if; ok := ok + 1;
  update public.profiles set role = 'admin' where id = a;
  update public.profiles set active = false where id = i;

  -- ADMIN cria serviço
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.services (name) values ('TESTE Serviço') returning id into svc;

  -- SALES
  perform set_config('request.jwt.claims', json_build_object('sub', s, 'role', 'authenticated')::text, true);
  begin insert into public.services (name) values ('TESTE proibido'); raise exception 'FALHA: sales criou serviço';
  exception when insufficient_privilege then ok := ok + 1; end;
  begin update public.profiles set role = 'admin' where id = s; raise exception 'FALHA: sales virou admin';
  exception when insufficient_privilege then ok := ok + 1; end;

  -- 1 empresa
  insert into public.companies (name, website, phone, source, source_id)
  values ('  TESTE Empresa ', 'https://www.Exemplo-Teste.com.br/x?y', '(11) 98765-4321', 'google_places', 'TEST_PLACE_1')
  returning id into comp;
  perform 1 from public.companies where id = comp and name = 'TESTE Empresa'
    and website_domain = 'exemplo-teste.com.br' and phone_normalized = '5511987654321' and created_by = s;
  if not found then raise exception 'FALHA: 1. normalização'; end if; ok := ok + 1;
  begin insert into public.companies (name, source, source_id) values ('Dup', 'google_places', 'TEST_PLACE_1');
    raise exception 'FALHA: dedup';
  exception when unique_violation then ok := ok + 1; end;
  -- 2 contato
  insert into public.contacts (company_id, name) values (comp, 'TESTE Contato') returning id into cont; ok := ok + 1;
  -- 3 campanha
  insert into public.campaigns (name, target_quantity, daily_limit) values ('TESTE Campanha', 20, 10) returning id into camp;
  insert into public.campaign_services values (camp, svc); ok := ok + 1;
  -- 4 vínculo
  insert into public.campaign_leads (campaign_id, company_id) values (camp, comp);
  begin insert into public.campaign_leads (campaign_id, company_id) values (camp, comp); raise exception 'FALHA: lead duplicado';
  exception when unique_violation then ok := ok + 1; end;
  -- 5 auditoria
  begin insert into public.audits (company_id, summary, created_by) values (comp, 'x', gen_random_uuid()); raise exception 'FALHA: sales gravou auditoria em nome de outro';
  exception when insufficient_privilege or foreign_key_violation then ok := ok + 1; end;
  execute 'set local role service_role';
  insert into public.audits (company_id, summary, confidence, recommended_service_id) values (comp, 'v1', 0.7, svc) returning id into aud;
  insert into public.audits (company_id, summary) values (comp, 'v2');
  if (select array_agg(version order by version) from public.audits where company_id = comp) <> '{1,2}' then
    raise exception 'FALHA: versão de auditoria'; end if; ok := ok + 1;
  -- 6 score
  insert into public.lead_scores (company_id, audit_id, score, deterministic_score, ai_score, justification)
  values (comp, aud, 72, 65, 80, 'TESTE'); ok := ok + 1;
  begin insert into public.lead_scores (company_id, score, justification) values (comp, 50, ' '); raise exception 'FALHA: score sem justificativa';
  exception when check_violation then ok := ok + 1; end;
  execute 'set local role authenticated';
  -- 7 deal
  insert into public.deals (company_id, contact_id, service_id, estimated_value) values (comp, cont, svc, 5000) returning id into deal; ok := ok + 1;
  -- 8 tarefa
  insert into public.tasks (deal_id, title) values (deal, 'TESTE ligar') returning id into task;
  if (select company_id from public.tasks where id = task) <> comp then raise exception 'FALHA: herança company'; end if; ok := ok + 1;
  update public.tasks set status = 'done' where id = task;
  if (select completed_at from public.tasks where id = task) is null then raise exception 'FALHA: completed_at'; end if; ok := ok + 1;
  insert into public.companies (name) values ('TESTE Outra') returning id into comp2;
  begin insert into public.tasks (company_id, deal_id, title) values (comp2, deal, 'x'); raise exception 'FALHA: deal de outra empresa';
  exception when check_violation then ok := ok + 1; end;
  -- 9 atualizar deal
  update public.deals set stage = 'proposal_sent' where id = deal;
  update public.deals set stage = 'won' where id = deal;
  if (select closed_at from public.deals where id = deal) is null then raise exception 'FALHA: closed_at'; end if; ok := ok + 1;
  -- mensagens
  insert into public.outreach_messages (company_id, deal_id, audit_id, channel, content) values (comp, deal, aud, 'email', 'TESTE') returning id into msg;
  begin update public.outreach_messages set status = 'sent', sent_at = now() where id = msg; raise exception 'FALHA: envio sem aprovação';
  exception when check_violation then ok := ok + 1; end;
  update public.outreach_messages set status = 'approved' where id = msg;
  if (select approved_by from public.outreach_messages where id = msg) <> s then raise exception 'FALHA: approved_by'; end if; ok := ok + 1;
  update public.companies set do_not_contact = true where id = comp;
  begin update public.outreach_messages set status = 'sent', sent_at = now() where id = msg; raise exception 'FALHA: não contatar';
  exception when check_violation then ok := ok + 1; end;
  insert into public.interactions (company_id, deal_id, channel, direction) values (comp, deal, 'whatsapp', 'outbound');
  insert into public.proposals (company_id, deal_id, value, status) values (comp, deal, 4800, 'sent');
  update public.companies set archived_at = now() where id = comp2;
  delete from public.companies where id = comp2; get diagnostics n = row_count;
  if n <> 0 then raise exception 'FALHA: sales excluiu'; end if; ok := ok + 1;
  -- 10 histórico
  if (select count(*) from public.activity_log where company_id = comp) < 10 then raise exception 'FALHA: histórico'; end if; ok := ok + 1;
  if (select count(*) from public.activity_log where deal_id = deal and entity_type = 'deals' and action = 'stage_change') <> 2 then raise exception 'FALHA: stage_change'; end if; ok := ok + 1;
  if (select count(*) from public.activity_log where entity_id = comp2 and action = 'archive') <> 1 then raise exception 'FALHA: archive'; end if; ok := ok + 1;
  if (select actor_id from public.activity_log where entity_id = task and action = 'status_change') <> s then raise exception 'FALHA: autor'; end if; ok := ok + 1;
  -- automação
  insert into public.automation_requests (operation, idempotency_key, requested_by) values ('audit.request', 'TESTE-1', s);
  begin insert into public.automation_requests (operation, idempotency_key, requested_by) values ('audit.request', 'TESTE-1', s); raise exception 'FALHA: idempotência';
  exception when unique_violation then ok := ok + 1; end;
  begin insert into public.automation_requests (operation, idempotency_key, requested_by) values ('audit.request', 'TESTE-2', a); raise exception 'FALHA: em nome de outro';
  exception when insufficient_privilege then ok := ok + 1; end;
  begin insert into public.ai_logs (provider, model, task_type, status, created_by) values ('anthropic', 'x', 'x', 'success', a); raise exception 'FALHA: ai_logs em nome de outro';
  exception when insufficient_privilege then ok := ok + 1; end;
  -- ADMIN
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  delete from public.companies where id = comp2; get diagnostics n = row_count;
  if n <> 1 then raise exception 'FALHA: admin não excluiu'; end if; ok := ok + 1;
  begin delete from public.companies where id = comp; raise exception 'FALHA: FK restrict';
  exception when foreign_key_violation then ok := ok + 1; end;
  begin insert into public.integration_settings (provider, configuration) values ('anthropic', '{"api_key":"x"}'); raise exception 'FALHA: segredo';
  exception when check_violation then ok := ok + 1; end;
  -- INATIVO
  perform set_config('request.jwt.claims', json_build_object('sub', i, 'role', 'authenticated')::text, true);
  if (select count(*) from public.companies) <> 0 then raise exception 'FALHA: inativo vê dados'; end if; ok := ok + 1;
  -- ANON
  execute 'set local role anon';
  begin perform 1 from public.companies; raise exception 'FALHA: anon acessou';
  exception when insufficient_privilege then ok := ok + 1; end;

  raise exception 'VALIDACAO_OK: % verificações passaram (transação desfeita, nada gravado)', ok;
end $$;
