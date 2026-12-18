-- Verifica permissões do bot. Rollback proposital.
do $$
declare
  s uuid := '00000000-0000-4000-8000-0000000000b1';
  a uuid := '00000000-0000-4000-8000-0000000000a1';
  cv uuid; n int;
begin
  insert into auth.users (id, email, aud, role) values
    (s, 'teste.sales@vexa.invalid', 'authenticated', 'authenticated'),
    (a, 'teste.admin@vexa.invalid', 'authenticated', 'authenticated');
  update public.profiles set role = 'admin' where id = a;
  insert into public.conversations (phone) values ('5561999990000') returning id into cv;
  insert into public.conversation_messages (conversation_id, direction, content, external_id) values (cv, 'inbound', 'oi', 'X1');
  begin insert into public.conversation_messages (conversation_id, direction, external_id) values (cv, 'inbound', 'X1'); raise exception 'FALHA duplicou id externo';
  exception when unique_violation then null; end;
  begin insert into public.bot_settings default values; raise exception 'FALHA segunda configuração';
  exception when unique_violation then null; end;
  begin insert into public.conversations (phone) values ('abc'); raise exception 'FALHA telefone inválido';
  exception when check_violation then null; end;

  perform set_config('request.jwt.claims', json_build_object('sub', s, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  if (select count(*) from public.bot_settings) <> 1 then raise exception 'FALHA vendedor não lê configuração'; end if;
  update public.bot_settings set outreach_enabled = true; get diagnostics n = row_count;
  if n <> 0 then raise exception 'FALHA vendedor alterou configuração'; end if;
  update public.conversations set status = 'human' where id = cv; get diagnostics n = row_count;
  if n <> 1 then raise exception 'FALHA vendedor não assumiu conversa'; end if;
  begin insert into public.conversation_messages (conversation_id, direction) values (cv, 'outbound'); raise exception 'FALHA vendedor gravou mensagem';
  exception when insufficient_privilege then null; end;

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  update public.bot_settings set outreach_enabled = true, owner_phone = '5561999998888'; get diagnostics n = row_count;
  if n <> 1 then raise exception 'FALHA admin não alterou'; end if;
  begin update public.bot_settings set owner_phone = '999'; raise exception 'FALHA aceitou telefone inválido';
  exception when check_violation then null; end;

  execute 'set local role anon';
  begin perform 1 from public.conversations; raise exception 'FALHA anon leu';
  exception when insufficient_privilege then null; end;
  raise exception 'BOT_OK: configuração única (só admin altera), conversa assumível, mensagens só pelo servidor, id externo único, anon bloqueado';
end $$;
