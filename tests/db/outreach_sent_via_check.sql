-- sent_via: valores permitidos e atualização pelo usuário ativo (marcar como enviada). Rollback proposital.
do $$
declare s uuid := '00000000-0000-4000-8000-0000000000c5'; co uuid; m uuid; n int;
begin
  insert into auth.users (id, email, aud, role) values (s, 'teste.via@vexa.invalid', 'authenticated', 'authenticated');
  insert into public.profiles (id, full_name, role, active) values (s, 'Teste', 'sales', true) on conflict (id) do update set active = true;
  insert into public.companies (name) values ('Empresa teste via') returning id into co;
  insert into public.outreach_messages (company_id, channel, content, status, approved_by, approved_at) values (co, 'whatsapp', 'oi', 'approved', s, now()) returning id into m;
  begin update public.outreach_messages set sent_via = 'pombo' where id = m; raise exception 'FALHA aceitou sent_via inválido';
  exception when check_violation then null; end;
  perform set_config('request.jwt.claims', json_build_object('sub', s, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  update public.outreach_messages set status = 'sent', sent_at = now(), sent_via = 'manual' where id = m; get diagnostics n = row_count;
  if n <> 1 then raise exception 'FALHA usuário ativo não marcou como enviada'; end if;
  raise exception 'SENT_VIA_OK: valores permitidos e usuário ativo registra o envio';
end $$;
