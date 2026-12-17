-- Verifica places_usage + places_usage_month + RLS. Termina em erro proposital (rollback).
do $$
declare
  s uuid := '00000000-0000-4000-8000-0000000000b1';
  i uuid := '00000000-0000-4000-8000-0000000000c1';
  camp uuid; n int;
begin
  insert into auth.users (id, email, aud, role) values
    (s, 'teste.sales@vexa.invalid', 'authenticated', 'authenticated'),
    (i, 'teste.inativo@vexa.invalid', 'authenticated', 'authenticated');
  update public.profiles set active = false where id = i;
  perform set_config('request.jwt.claims', json_build_object('sub', s, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  insert into public.campaigns (name, segment, location) values ('TESTE', 'dentista', 'Brasília') returning id into camp;
  insert into public.places_usage (campaign_id, requests, results) values (camp, 3, 55);
  insert into public.places_usage (campaign_id, requests, results) values (camp, 2, 30);
  insert into public.places_usage (campaign_id, sku, requests) values (camp, 'text_search_pro', 9);
  n := public.places_usage_month();
  if n <> 5 then raise exception 'FALHA soma mensal=%', n; end if;
  if public.places_usage_month('text_search_pro') <> 9 then raise exception 'FALHA sku'; end if;

  begin insert into public.places_usage (requests, created_by) values (1, i); raise exception 'FALHA em nome de outro';
  exception when insufficient_privilege then null; end;
  begin update public.places_usage set requests = 0; get diagnostics n = row_count; if n > 0 then raise exception 'FALHA update permitido'; end if;
  exception when insufficient_privilege then null; end;

  update public.campaigns set last_run_at = now(), last_run_summary = '{"created":1}' where id = camp;
  insert into public.companies (name, source, source_id, google_maps_url) values ('TESTE G', 'google_places', 'ChIJ_TESTE', 'https://maps.google.com/?cid=1');

  perform set_config('request.jwt.claims', json_build_object('sub', i, 'role', 'authenticated')::text, true);
  if public.places_usage_month() <> 0 then raise exception 'FALHA inativo vê uso'; end if;
  execute 'set local role anon';
  begin perform public.places_usage_month(); raise exception 'FALHA anon';
  exception when insufficient_privilege then null; end;

  raise exception 'HUNTER_OK: uso mensal por SKU, RLS (autor, sem update, inativo=0, anon bloqueado)';
end $$;
