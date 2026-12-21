-- Pausa da equipe: padrão de 2 h, limites, e o usuário pode limpar o prazo (mas não mexer no telefone). Rollback proposital.
do $$
declare s uuid := '00000000-0000-4000-8000-0000000000c4'; c uuid; n int; h int;
begin
  select human_pause_hours into h from public.bot_settings where id;
  if h <> 2 then raise exception 'FALHA padrão da pausa: %', h; end if;
  begin update public.bot_settings set human_pause_hours = 0 where id; raise exception 'FALHA aceitou pausa 0';
  exception when check_violation then null; end;
  begin update public.bot_settings set human_pause_hours = 73 where id; raise exception 'FALHA aceitou pausa 73';
  exception when check_violation then null; end;
  insert into auth.users (id, email, aud, role) values (s, 'teste.pausa@vexa.invalid', 'authenticated', 'authenticated');
  insert into public.conversations (phone, status, bot_paused_until) values ('5561900000011', 'human', now() + interval '2 hours') returning id into c;
  perform set_config('request.jwt.claims', json_build_object('sub', s, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  update public.conversations set status = 'bot', bot_paused_until = null, handoff_reason = null where id = c; get diagnostics n = row_count;
  if n <> 1 then raise exception 'FALHA usuário não conseguiu devolver ao bot'; end if;
  begin update public.conversations set phone = '5561999999999' where id = c; raise exception 'FALHA alterou telefone';
  exception when insufficient_privilege then null; end;
  raise exception 'TEAM_PAUSE_OK: padrão 2 h, limites 1–72 h, usuário limpa o prazo e não mexe no telefone';
end $$;
