-- Descoberta: padrão {}, só objeto, tamanho limitado, leitura pelo usuário e escrita só pelo servidor. Rollback proposital.
do $$
declare s uuid := '00000000-0000-4000-8000-0000000000c3'; c uuid; d jsonb;
begin
  insert into auth.users (id, email, aud, role) values (s, 'teste.disc@vexa.invalid', 'authenticated', 'authenticated');
  insert into public.conversations (phone) values ('5561900000010') returning id into c;
  select discovery into d from public.conversations where id = c;
  if d <> '{}'::jsonb then raise exception 'FALHA padrão diferente de {}: %', d; end if;
  begin update public.conversations set discovery = '[1,2]' where id = c; raise exception 'FALHA aceitou lista';
  exception when check_violation then null; end;
  begin update public.conversations set discovery = jsonb_build_object('dor', repeat('x', 5000)) where id = c; raise exception 'FALHA aceitou texto enorme';
  exception when check_violation then null; end;
  update public.conversations set discovery = '{"dor": "perde contatos à noite"}' where id = c;
  perform set_config('request.jwt.claims', json_build_object('sub', s, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select discovery into d from public.conversations where id = c;
  if d->>'dor' is distinct from 'perde contatos à noite' then raise exception 'FALHA usuário não lê a descoberta'; end if;
  begin update public.conversations set discovery = '{}' where id = c; raise exception 'FALHA usuário alterou a descoberta pela API';
  exception when insufficient_privilege then null; end;
  raise exception 'DISCOVERY_OK: padrão {}, só objeto, tamanho limitado, leitura liberada e escrita só pelo servidor';
end $$;
