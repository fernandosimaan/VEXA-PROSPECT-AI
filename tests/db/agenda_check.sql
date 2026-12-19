-- Verifica a agenda (Etapa 13). Rollback proposital.
do $$
declare
  s uuid := '00000000-0000-4000-8000-0000000000b1';
  a uuid := '00000000-0000-4000-8000-0000000000a1';
  m uuid; n int;
begin
  insert into auth.users (id, email, aud, role) values
    (s, 'teste.sales@vexa.invalid', 'authenticated', 'authenticated'),
    (a, 'teste.admin@vexa.invalid', 'authenticated', 'authenticated');
  update public.profiles set role = 'admin' where id = a;
  if (select count(*) from public.agenda_availability) <> 10 then raise exception 'FALHA horários padrão'; end if;

  -- servidor (dono da tabela) grava reuniões; sobreposição ativa é recusada pelo banco
  insert into public.meetings (title, starts_at, ends_at) values ('A', '2027-01-04 10:00-03', '2027-01-04 10:30-03') returning id into m;
  begin insert into public.meetings (title, starts_at, ends_at) values ('B', '2027-01-04 10:15-03', '2027-01-04 10:45-03'); raise exception 'FALHA aceitou reunião sobreposta';
  exception when exclusion_violation then null; end;
  insert into public.meetings (title, starts_at, ends_at) values ('C', '2027-01-04 10:30-03', '2027-01-04 11:00-03'); -- encostada: ok
  update public.meetings set status = 'cancelled' where id = m;
  insert into public.meetings (title, starts_at, ends_at) values ('D', '2027-01-04 10:00-03', '2027-01-04 10:30-03'); -- horário liberado ao cancelar
  begin insert into public.meetings (title, starts_at, ends_at) values ('E', '2027-01-04 11:00-03', '2027-01-04 11:00-03'); raise exception 'FALHA fim = início';
  exception when check_violation then null; end;
  begin insert into public.agenda_availability (weekday, start_time, end_time) values (1, '13:00', '12:00'); raise exception 'FALHA faixa invertida';
  exception when check_violation then null; end;
  insert into public.google_credentials (refresh_token_enc) values ('x');

  perform set_config('request.jwt.claims', json_build_object('sub', s, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  if (select count(*) from public.meetings) <> 3 then raise exception 'FALHA vendedor não lê reuniões'; end if;
  begin perform 1 from public.google_credentials; raise exception 'FALHA usuário leu credencial do Google';
  exception when insufficient_privilege then null; end;
  begin insert into public.meetings (title, starts_at, ends_at) values ('X', '2027-01-05 10:00-03', '2027-01-05 10:30-03'); raise exception 'FALHA usuário criou reunião sem o servidor';
  exception when insufficient_privilege then null; end;
  update public.agenda_settings set meeting_minutes = 60; get diagnostics n = row_count;
  if n <> 0 then raise exception 'FALHA vendedor alterou regras'; end if;
  begin insert into public.agenda_availability (weekday, start_time, end_time) values (6, '09:00', '10:00'); raise exception 'FALHA vendedor alterou horários';
  exception when insufficient_privilege then null; end;
  insert into public.agenda_blocks (starts_at, ends_at, reason) values ('2027-01-06 00:00-03', '2027-01-07 00:00-03', 'Feriado');
  begin insert into public.agenda_blocks (starts_at, ends_at, created_by) values ('2027-01-08 00:00-03', '2027-01-09 00:00-03', a); raise exception 'FALHA bloqueio em nome de outro';
  exception when insufficient_privilege then null; end;
  insert into public.agenda_date_hours (day, start_time, end_time) values ('2027-01-09', '08:00', '12:00');
  begin insert into public.agenda_date_hours (day, start_time, end_time, created_by) values ('2027-01-10', '08:00', '12:00', a); raise exception 'FALHA horário especial em nome de outro';
  exception when insufficient_privilege then null; end;
  update public.meetings set status = 'cancelled' where title = 'C'; get diagnostics n = row_count;
  if n <> 1 then raise exception 'FALHA vendedor não cancelou'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  update public.agenda_settings set meeting_minutes = 45; get diagnostics n = row_count;
  if n <> 1 then raise exception 'FALHA admin não alterou regras'; end if;
  insert into public.agenda_availability (weekday, start_time, end_time) values (6, '09:00', '10:00');

  execute 'set local role anon';
  begin perform 1 from public.meetings; raise exception 'FALHA anon leu';
  exception when insufficient_privilege then null; end;
  raise exception 'AGENDA_OK: sem sobreposição (banco), reunião só pelo servidor, credencial do Google invisível, regras/horários só admin, bloqueios e horários especiais em nome próprio, anon bloqueado';
end $$;
