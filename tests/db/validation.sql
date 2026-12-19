-- Validação do banco (Manual, Parte 3.4) + testes de RLS e regras.
-- Executa tudo em UMA transação e termina com ROLLBACK: nada é gravado.
-- Uso: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/db/validation.sql
-- Qualquer falha interrompe o script com "FALHA: ...".

\set ON_ERROR_STOP 1
\set QUIET 1
\pset tuples_only on
begin;

create function pg_temp.ok(cond boolean, label text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FALHA: %', label; end if;
  raise notice 'OK  %', label;
end $$;

create function pg_temp.fails(stmt text, label text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    raise notice 'OK  % (bloqueado: %)', label, sqlerrm;
    return;
  end;
  raise exception 'FALHA: % (deveria ter sido bloqueado)', label;
end $$;
grant execute on all functions in schema pg_temp to public;

-- Usuários de teste (somente nesta transação) --------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000a1', 'teste.admin@vexa.invalid', '{"full_name":"Teste Admin"}'),
  ('00000000-0000-4000-8000-0000000000b1', 'teste.sales@vexa.invalid', '{"full_name":"Teste Sales"}'),
  ('00000000-0000-4000-8000-0000000000c1', 'teste.inativo@vexa.invalid', '{}');
select pg_temp.ok((select count(*) = 3 from public.profiles where email like 'teste.%@vexa.invalid'),
  'trigger cria profile para novos usuários');
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-0000000000a1';
update public.profiles set active = false where id = '00000000-0000-4000-8000-0000000000c1';

-- ===== ADMIN: catálogo de serviços =====
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000a1"}';
insert into public.services (name, description) values ('TESTE Serviço', 'registro de teste')
  returning id as service_id \gset

-- ===== SALES =====
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000b1"}';

select pg_temp.fails($$insert into public.services (name) values ('TESTE proibido')$$,
  'sales não cria serviço');
select pg_temp.fails($$update public.profiles set role = 'admin' where id = auth.uid()$$,
  'sales não se promove a admin');

-- 1. Criar empresa
insert into public.companies (name, website, phone, city, state, segment, source, source_id)
values ('  TESTE Empresa  ', 'https://www.Exemplo-Teste.com.br/contato?x=1', '(11) 98765-4321',
        'São Paulo', 'SP', 'Clínicas', 'google_places', 'TEST_PLACE_1')
returning id as company_id \gset
select pg_temp.ok((select name = 'TESTE Empresa' and website_domain = 'exemplo-teste.com.br'
                          and phone_normalized = '5511987654321' and created_by = auth.uid()
                   from public.companies where id = :'company_id'),
  '1. empresa criada e normalizada (nome, domínio, telefone, autor)');
select pg_temp.fails($$insert into public.companies (name, source, source_id) values ('Dup', 'google_places', 'TEST_PLACE_1')$$,
  'deduplicação por (source, source_id)');

-- 2. Criar contato vinculado
insert into public.contacts (company_id, name, position, email)
values (:'company_id', 'TESTE Contato', 'Diretor', 'contato@exemplo-teste.invalid')
returning id as contact_id \gset
select pg_temp.ok((select count(*) = 1 from public.contacts where company_id = :'company_id'),
  '2. contato vinculado à empresa');

-- 3. Criar campanha
insert into public.campaigns (name, segment, location, search_parameters, target_quantity, daily_limit)
values ('TESTE Campanha', 'Clínicas', 'São Paulo/SP', '{"keyword":"clínica"}', 20, 10)
returning id as campaign_id \gset
insert into public.campaign_services (campaign_id, service_id) values (:'campaign_id', :'service_id');
select pg_temp.ok((select status = 'draft' and created_by = auth.uid() from public.campaigns where id = :'campaign_id'),
  '3. campanha criada (draft) com serviço associado');

-- 4. Associar empresa à campanha
insert into public.campaign_leads (campaign_id, company_id) values (:'campaign_id', :'company_id');
select pg_temp.fails(format($$insert into public.campaign_leads (campaign_id, company_id) values (%L, %L)$$,
  :'campaign_id', :'company_id'), '4. empresa não duplica na mesma campanha');
select pg_temp.ok(true, '4. empresa associada à campanha');

-- 5. Auditoria: usuário só grava em nome próprio (D-042); servidor grava sem autor
select pg_temp.fails(format($$insert into public.audits (company_id, summary, created_by) values (%L, 'x', gen_random_uuid())$$, :'company_id'),
  '5. sales não grava auditoria em nome de outro');
reset role;
set local role service_role;
insert into public.audits (company_id, summary, observed_facts, hypotheses, opportunities, confidence, sources, recommended_service_id)
values (:'company_id', 'TESTE resumo', '[{"fact":"site sem HTTPS"}]', '[{"hypothesis":"baixa captação online"}]',
        '[{"opportunity":"site novo"}]', 0.70, '[{"url":"https://exemplo-teste.invalid"}]', :'service_id')
returning id as audit_id \gset
insert into public.audits (company_id, summary) values (:'company_id', 'TESTE resumo v2');
select pg_temp.ok((select array_agg(version order by version) = '{1,2}' from public.audits where company_id = :'company_id'),
  '5. auditorias criadas com versão sequencial (1, 2)');

-- 6. Criar pontuação
insert into public.lead_scores (company_id, audit_id, score, deterministic_score, ai_score, criteria, justification)
values (:'company_id', :'audit_id', 72, 65, 80, '{"tem_site":true}', 'TESTE justificativa');
select pg_temp.fails(format($$insert into public.lead_scores (company_id, score, justification) values (%L, 50, '  ')$$, :'company_id'),
  '6. pontuação exige justificativa');
select pg_temp.ok(true, '6. pontuação criada');
reset role;

-- volta a ser sales
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000b1"}';

-- 7. Criar oportunidade
insert into public.deals (company_id, contact_id, service_id, estimated_value, probability, responsible_user)
values (:'company_id', :'contact_id', :'service_id', 5000, 30, auth.uid())
returning id as deal_id \gset
select pg_temp.ok((select stage = 'new_lead' from public.deals where id = :'deal_id'), '7. oportunidade criada em new_lead');

-- 8. Criar tarefa (company_id herdado do deal)
insert into public.tasks (deal_id, title, priority, due_date, assigned_to)
values (:'deal_id', 'TESTE ligar', 'high', now() + interval '1 day', auth.uid())
returning id as task_id \gset
select pg_temp.ok((select company_id = :'company_id' from public.tasks where id = :'task_id'),
  '8. tarefa criada e vinculada à empresa do negócio');
update public.tasks set status = 'done' where id = :'task_id';
select pg_temp.ok((select completed_at is not null from public.tasks where id = :'task_id'), '8. concluir tarefa preenche completed_at');

insert into public.companies (name) values ('TESTE Outra') returning id as other_company_id \gset
select pg_temp.fails(format($$insert into public.tasks (company_id, deal_id, title) values (%L, %L, 'x')$$,
  :'other_company_id', :'deal_id'), 'tarefa não aceita deal de outra empresa');

-- 9. Atualizar oportunidade
update public.deals set stage = 'proposal_sent', proposal_value = 4800 where id = :'deal_id';
update public.deals set stage = 'won' where id = :'deal_id';
select pg_temp.ok((select stage = 'won' and closed_at is not null from public.deals where id = :'deal_id'),
  '9. oportunidade atualizada; fechamento registra closed_at');

-- Abordagens: rascunho → aprovação humana; bloqueios
insert into public.outreach_messages (company_id, deal_id, audit_id, channel, content)
values (:'company_id', :'deal_id', :'audit_id', 'email', 'TESTE mensagem') returning id as msg_id \gset
select pg_temp.fails(format($$update public.outreach_messages set status = 'sent', sent_at = now() where id = %L$$, :'msg_id'),
  'mensagem não pode ser enviada sem aprovação');
update public.outreach_messages set status = 'approved' where id = :'msg_id';
select pg_temp.ok((select approved_by = auth.uid() and approved_at is not null from public.outreach_messages where id = :'msg_id'),
  'aprovação registra usuário e data');
update public.companies set do_not_contact = true where id = :'company_id';
select pg_temp.fails(format($$update public.outreach_messages set status = 'sent', sent_at = now() where id = %L$$, :'msg_id'),
  'não contatar bloqueia envio');

-- Interação e proposta
insert into public.interactions (company_id, deal_id, contact_id, channel, type, content, direction)
values (:'company_id', :'deal_id', :'contact_id', 'whatsapp', 'message', 'TESTE oi', 'outbound');
insert into public.proposals (company_id, deal_id, service_id, value, status, valid_until)
values (:'company_id', :'deal_id', :'service_id', 4800, 'sent', current_date + 15);

-- Arquivamento e exclusão
update public.companies set archived_at = now() where id = :'other_company_id';
with d as (delete from public.companies where id = :'other_company_id' returning 1)
select pg_temp.ok(count(*) = 0, 'sales não exclui empresa (RLS)') from d;

-- 10. Consultar histórico
select pg_temp.ok((select count(*) >= 10 from public.activity_log where company_id = :'company_id'),
  '10. histórico registrado para a empresa');
select pg_temp.ok((select count(*) = 2 from public.activity_log
                   where deal_id = :'deal_id' and entity_type = 'deals' and action = 'stage_change'),
  '10. mudanças de etapa no histórico');
select pg_temp.ok((select count(*) = 1 from public.activity_log
                   where entity_id = :'other_company_id' and action = 'archive'), '10. arquivamento no histórico');
select pg_temp.ok((select actor_id = auth.uid() from public.activity_log
                   where entity_id = :'task_id' and action = 'status_change'), '10. histórico registra autor');
\echo '--- Linha do tempo da empresa de teste ---'
select created_at::time(0) as hora, entity_type, action from public.activity_log
 where company_id = :'company_id' order by created_at, entity_type;

-- Automação: idempotência e autoria
insert into public.automation_requests (operation, idempotency_key, payload, requested_by)
values ('audit.request', 'TESTE-key-1', '{}', auth.uid());
select pg_temp.fails($$insert into public.automation_requests (operation, idempotency_key, requested_by) values ('audit.request', 'TESTE-key-1', auth.uid())$$,
  'idempotência de automation_requests');
select pg_temp.fails($$insert into public.automation_requests (operation, idempotency_key, requested_by) values ('audit.request', 'TESTE-key-2', '00000000-0000-4000-8000-0000000000a1')$$,
  'usuário não cria solicitação em nome de outro');
select pg_temp.fails($$insert into public.ai_logs (provider, model, task_type, status, created_by) values ('anthropic', 'x', 'x', 'success', '00000000-0000-4000-8000-0000000000a1')$$,
  'usuário não grava ai_logs em nome de outro (D-035)');

-- ===== ADMIN: exclusão e segredos =====
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000a1"}';
with d as (delete from public.companies where id = :'other_company_id' returning 1)
select pg_temp.ok(count(*) = 1, 'admin exclui empresa sem vínculos') from d;
select pg_temp.fails(format($$delete from public.companies where id = %L$$, :'company_id'),
  'empresa com histórico comercial não é excluída (FK restrict)');
select pg_temp.fails($$insert into public.integration_settings (provider, configuration) values ('anthropic', '{"api_key":"x"}')$$,
  'integration_settings rejeita segredos');

-- ===== INATIVO e ANON =====
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000c1"}';
select pg_temp.ok((select count(*) = 0 from public.companies), 'usuário inativo não vê empresas');
reset role;
set local role anon;
select pg_temp.fails($$select 1 from public.companies$$, 'anon não acessa tabelas');
reset role;

\echo '=== VALIDAÇÃO CONCLUÍDA SEM FALHAS ==='
rollback;
