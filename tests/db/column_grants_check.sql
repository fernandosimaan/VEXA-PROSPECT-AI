-- Usuário só muda status/motivo em conversas e status em reuniões. Rollback proposital.
do $$
declare s uuid := '00000000-0000-4000-8000-0000000000c1'; c uuid; m uuid; n int;
begin
  insert into auth.users (id, email, aud, role) values (s, 'teste.col@vexa.invalid', 'authenticated', 'authenticated');
  insert into public.conversations (phone) values ('5561900000001') returning id into c;
  insert into public.meetings (title, starts_at, ends_at, meet_link, phone) values ('T', '2027-02-01 10:00-03', '2027-02-01 10:30-03', 'https://meet.google.com/abc', '5561900000001') returning id into m;
  perform set_config('request.jwt.claims', json_build_object('sub', s, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  update public.conversations set status = 'human', handoff_reason = 'teste' where id = c; get diagnostics n = row_count;
  if n <> 1 then raise exception 'FALHA não alterou status da conversa'; end if;
  begin update public.conversations set phone = '5561999999999' where id = c; raise exception 'FALHA alterou telefone da conversa';
  exception when insufficient_privilege then null; end;
  update public.meetings set status = 'done' where id = m; get diagnostics n = row_count;
  if n <> 1 then raise exception 'FALHA não alterou status da reunião'; end if;
  begin update public.meetings set meet_link = 'https://golpe.example' where id = m; raise exception 'FALHA alterou link do Meet';
  exception when insufficient_privilege then null; end;
  begin update public.meetings set phone = '5561999999999' where id = m; raise exception 'FALHA alterou telefone da reunião';
  exception when insufficient_privilege then null; end;
  raise exception 'COLUMNS_OK: conversas (status/motivo) e reuniões (status) só nas colunas permitidas';
end $$;
