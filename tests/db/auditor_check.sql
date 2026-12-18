-- Verifica audits/lead_scores (autor, imutáveis), cópia da nota na empresa e histórico resumido. Rollback proposital.
do $$
declare
  s uuid := '00000000-0000-4000-8000-0000000000b1';
  i uuid := '00000000-0000-4000-8000-0000000000c1';
  co uuid; au uuid; n int; v int;
begin
  insert into auth.users (id, email, aud, role) values
    (s, 'teste.sales@vexa.invalid', 'authenticated', 'authenticated'),
    (i, 'teste.inativo@vexa.invalid', 'authenticated', 'authenticated');
  update public.profiles set active = false where id = i;
  perform set_config('request.jwt.claims', json_build_object('sub', s, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  insert into public.companies (name) values ('TESTE AUDITOR') returning id into co;
  insert into public.audits (company_id, summary, observed_facts, confidence) values (co, 'x', '[{"fact":"f","source":"crm"}]', 0.7) returning id into au;
  insert into public.audits (company_id, summary) values (co, 'y');
  if (select max(version) from public.audits where company_id = co) <> 2 then raise exception 'FALHA versão'; end if;
  insert into public.lead_scores (company_id, audit_id, score, deterministic_score, ai_score, justification) values (co, au, 72, 60, 80, 'ok');
  select lead_score into v from public.companies where id = co;
  if v is distinct from 72 then raise exception 'FALHA cópia da nota=%', v; end if;
  if (select scored_at from public.companies where id = co) is null then raise exception 'FALHA scored_at'; end if;
  if (select created_by from public.lead_scores where company_id = co) <> s then raise exception 'FALHA autor nota'; end if;

  -- histórico: análise e nota resumidas; cópia na empresa não gera "Empresa atualizada"
  select count(*) into n from public.activity_log where company_id = co and entity_type = 'companies' and action = 'update';
  if n <> 0 then raise exception 'FALHA cópia gerou histórico'; end if;
  if (select changes from public.activity_log where entity_type = 'lead_scores' and company_id = co) <> '{"score": 72}'::jsonb then raise exception 'FALHA histórico nota'; end if;
  if exists (select 1 from public.activity_log where entity_type = 'audits' and company_id = co and changes ? 'observed_facts') then raise exception 'FALHA histórico análise grande'; end if;

  -- imutáveis para vendedor; nada em nome de outro
  update public.audits set summary = 'z' where id = au; get diagnostics n = row_count;
  if n <> 0 then raise exception 'FALHA vendedor editou análise'; end if;
  delete from public.lead_scores where company_id = co; get diagnostics n = row_count;
  if n <> 0 then raise exception 'FALHA vendedor apagou nota'; end if;
  begin insert into public.audits (company_id, created_by) values (co, i); raise exception 'FALHA em nome de outro';
  exception when insufficient_privilege then null; end;

  -- inativo não grava
  perform set_config('request.jwt.claims', json_build_object('sub', i, 'role', 'authenticated')::text, true);
  begin insert into public.lead_scores (company_id, score, justification) values (co, 10, 'x'); raise exception 'FALHA inativo grava';
  exception when insufficient_privilege then null; end;

  raise exception 'AUDITOR_OK: versão, autor, nota copiada p/ empresa, histórico resumido, imutável p/ vendedor, inativo bloqueado';
end $$;
