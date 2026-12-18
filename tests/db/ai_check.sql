-- Verifica ai_logs (autor, RLS) + ai_spend + ai_budgets (só admin). Termina em erro proposital (rollback).
do $$
declare
  s uuid := '00000000-0000-4000-8000-0000000000b1';
  i uuid := '00000000-0000-4000-8000-0000000000c1';
  a uuid := '00000000-0000-4000-8000-0000000000a1';
  n int; v numeric;
begin
  insert into auth.users (id, email, aud, role) values
    (s, 'teste.sales@vexa.invalid', 'authenticated', 'authenticated'),
    (i, 'teste.inativo@vexa.invalid', 'authenticated', 'authenticated'),
    (a, 'teste.admin@vexa.invalid', 'authenticated', 'authenticated');
  update public.profiles set active = false where id = i;
  update public.profiles set role = 'admin' where id = a;

  perform set_config('request.jwt.claims', json_build_object('sub', s, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.ai_logs (provider, model, task_type, tokens_input, tokens_output, estimated_cost, status)
    values ('anthropic', 'claude-haiku-5-5', 'test', 100, 50, 0.25, 'success');
  insert into public.ai_logs (provider, model, task_type, estimated_cost, status, error_message)
    values ('anthropic', 'claude-haiku-5-5', 'test', 0.5, 'error', 'x');
  v := public.ai_spend('month');
  if v <> 0.75 then raise exception 'FALHA gasto mês=%', v; end if;
  if public.ai_spend('day') <> 0.75 then raise exception 'FALHA gasto dia'; end if;
  if (select count(*) from public.ai_logs where created_by = s) <> 2 then raise exception 'FALHA autor padrão'; end if;

  begin insert into public.ai_logs (provider, model, task_type, status, created_by) values ('anthropic', 'm', 't', 'success', i);
    raise exception 'FALHA em nome de outro';
  exception when insufficient_privilege then null; end;
  begin update public.ai_logs set estimated_cost = 0; raise exception 'FALHA update permitido';
  exception when insufficient_privilege then null; end;
  begin delete from public.ai_logs; raise exception 'FALHA delete permitido';
  exception when insufficient_privilege then null; end;
  begin insert into public.ai_budgets (scope, period, limit_usd) values ('global', 'month', 5); raise exception 'FALHA vendedor cria orçamento';
  exception when insufficient_privilege then null; end;

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  insert into public.ai_budgets (scope, period, limit_usd) values ('global', 'month', 5)
    on conflict (scope, campaign_id, period) do update set limit_usd = excluded.limit_usd;
  insert into public.ai_budgets (scope, period, limit_usd) values ('global', 'month', 8)
    on conflict (scope, campaign_id, period) do update set limit_usd = excluded.limit_usd;
  select count(*) into n from public.ai_budgets where scope = 'global' and period = 'month';
  if n <> 1 or (select limit_usd from public.ai_budgets where scope = 'global' and period = 'month') <> 8 then raise exception 'FALHA upsert orçamento'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', i, 'role', 'authenticated')::text, true);
  if public.ai_spend() <> 0 then raise exception 'FALHA inativo vê gasto'; end if;
  begin insert into public.ai_logs (provider, model, task_type, status) values ('anthropic', 'm', 't', 'success'); raise exception 'FALHA inativo grava';
  exception when insufficient_privilege then null; end;
  execute 'set local role anon';
  begin perform public.ai_spend(); raise exception 'FALHA anon';
  exception when insufficient_privilege then null; end;

  raise exception 'AI_OK: autor, gasto dia/mês, sem update/delete, orçamento só admin (upsert), inativo e anon bloqueados';
end $$;
