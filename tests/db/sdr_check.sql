-- Verifica abordagens: aprovação, edição volta a rascunho, envio só aprovado, enviada imutável, não contatar, histórico resumido.
do $$
declare
  s uuid := '00000000-0000-4000-8000-0000000000b1';
  co uuid; co2 uuid; m uuid; r record; n int;
begin
  insert into auth.users (id, email, aud, role) values (s, 'teste.sales@vexa.invalid', 'authenticated', 'authenticated');
  perform set_config('request.jwt.claims', json_build_object('sub', s, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  insert into public.companies (name) values ('TESTE SDR') returning id into co;
  insert into public.outreach_messages (company_id, channel, content, diagnosis, qualification_questions, next_action)
    values (co, 'whatsapp', 'Olá!', 'd', '["q1","q2"]', 'ligar') returning id into m;

  begin update public.outreach_messages set status = 'sent', sent_at = now() where id = m; raise exception 'FALHA enviou rascunho';
  exception when check_violation then null; end;

  update public.outreach_messages set status = 'approved' where id = m;
  select * into r from public.outreach_messages where id = m;
  if r.approved_by <> s or r.approved_at is null then raise exception 'FALHA aprovação sem autor'; end if;

  update public.outreach_messages set content = 'Olá, editado' where id = m;
  select * into r from public.outreach_messages where id = m;
  if r.status <> 'draft' or r.approved_by is not null then raise exception 'FALHA edição manteve aprovação'; end if;

  update public.outreach_messages set status = 'approved' where id = m;
  update public.outreach_messages set status = 'sent', sent_at = now() where id = m;
  begin update public.outreach_messages set content = 'mudou' where id = m; raise exception 'FALHA editou enviada';
  exception when check_violation then null; end;
  begin update public.outreach_messages set status = 'draft' where id = m; raise exception 'FALHA voltou enviada';
  exception when check_violation then null; end;

  -- não contatar bloqueia aprovação
  insert into public.companies (name, do_not_contact) values ('TESTE SDR NC', true) returning id into co2;
  insert into public.outreach_messages (company_id, channel, content) values (co2, 'whatsapp', 'x') returning id into m;
  begin update public.outreach_messages set status = 'approved' where id = m; raise exception 'FALHA aprovou não contatar';
  exception when check_violation then null; end;

  -- histórico sem o texto
  if exists (select 1 from public.activity_log where entity_type = 'outreach_messages' and company_id = co and changes::text like '%Olá%') then
    raise exception 'FALHA histórico com texto'; end if;
  select count(*) into n from public.activity_log where entity_type = 'outreach_messages' and company_id = co and action = 'status_change';
  if n < 3 then raise exception 'FALHA histórico de status (%)', n; end if;

  raise exception 'SDR_OK: aprovação com autor, edição volta a rascunho, envio só aprovado, enviada imutável, não contatar, histórico sem texto';
end $$;
