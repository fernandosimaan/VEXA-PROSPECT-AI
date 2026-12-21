-- Retomada combinada: colunas, limite do texto e permissões. Rollback proposital.
do $$
declare s uuid := '00000000-0000-4000-8000-0000000000c2'; c uuid; n int; v timestamptz;
begin
  insert into auth.users (id, email, aud, role) values (s, 'teste.resume@vexa.invalid', 'authenticated', 'authenticated');
  insert into public.conversations (phone, resume_at, resume_note) values ('5561900000009', '2027-01-04 09:30-03', 'início de janeiro') returning id into c;
  begin
    update public.conversations set resume_note = repeat('x', 301) where id = c;
    raise exception 'FALHA aceitou resume_note com 301 caracteres';
  exception when check_violation then null; end;
  perform set_config('request.jwt.claims', json_build_object('sub', s, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select resume_at into v from public.conversations where id = c;
  if v is distinct from '2027-01-04 09:30-03'::timestamptz then raise exception 'FALHA usuário não lê resume_at (leu %)', v; end if;
  begin
    update public.conversations set resume_at = now() where id = c;
    raise exception 'FALHA usuário alterou resume_at pela API';
  exception when insufficient_privilege then null; end;
  raise exception 'RESUME_OK: colunas criadas, texto limitado, leitura liberada e escrita só pelo servidor';
end $$;
