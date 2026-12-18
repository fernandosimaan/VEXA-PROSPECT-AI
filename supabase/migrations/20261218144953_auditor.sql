-- Vexa Prospect AI — 012 Auditor + Lead Scoring: gravação pelo usuário da sessão, nota denormalizada na empresa.

-- Autor da pontuação
alter table public.lead_scores add column created_by uuid references public.profiles (id) default auth.uid();
create index lead_scores_created_by_idx on public.lead_scores (created_by);

-- Última nota na empresa (ordenar a lista sem subconsulta)
alter table public.companies
  add column lead_score integer check (lead_score between 0 and 100),
  add column scored_at  timestamptz;
create index companies_lead_score_idx on public.companies (lead_score desc nulls last) where archived_at is null;

-- Análises e notas: qualquer usuário ativo cria em seu nome; alterar/excluir continua só admin (resultado imutável)
drop policy audits_insert on public.audits;
create policy audits_insert on public.audits for insert to authenticated
  with check ((select private.is_active_user()) and created_by = (select auth.uid()));
drop policy lead_scores_insert on public.lead_scores;
create policy lead_scores_insert on public.lead_scores for insert to authenticated
  with check ((select private.is_active_user()) and created_by = (select auth.uid()));

-- Ao gravar uma nota, copia para a empresa (com as permissões de quem gravou)
create or replace function public.lead_scores_sync_company()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  update public.companies set lead_score = new.score, scored_at = new.created_at where id = new.company_id;
  return null;
end $$;
revoke execute on function public.lead_scores_sync_company() from public, anon, authenticated;
create trigger lead_scores_sync after insert on public.lead_scores
  for each row execute function public.lead_scores_sync_company();

-- Histórico: ignora a cópia da nota na empresa e registra análise/nota de forma resumida
create or replace function public.log_activity()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_new     jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_old     jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_row     jsonb := coalesce(v_new, v_old);
  v_action  text  := lower(tg_op);
  v_changes jsonb := '{}'::jsonb;
  v_key     text;
  v_company uuid;
  v_deal    uuid;
begin
  if tg_op = 'UPDATE' then
    for v_key in select jsonb_object_keys(v_new) loop
      if v_key not in ('updated_at', 'lead_score', 'scored_at')
         and (v_new -> v_key) is distinct from (v_old -> v_key) then
        v_changes := v_changes || jsonb_build_object(
          v_key, jsonb_build_object('old', v_old -> v_key, 'new', v_new -> v_key));
      end if;
    end loop;
    if v_changes = '{}'::jsonb then
      return null;  -- nada relevante mudou
    end if;
    if v_changes ? 'stage' then
      v_action := 'stage_change';
    elsif v_changes ? 'archived_at' then
      v_action := case when v_new ->> 'archived_at' is null then 'unarchive' else 'archive' end;
    elsif v_changes ? 'status' then
      v_action := 'status_change';
    end if;
  elsif tg_op = 'INSERT' then
    if tg_table_name = 'audits' then
      v_changes := jsonb_build_object('version', v_new -> 'version', 'confidence', v_new -> 'confidence');
    elsif tg_table_name = 'lead_scores' then
      v_changes := jsonb_build_object('score', v_new -> 'score');
    else
      v_changes := v_new - 'created_at' - 'updated_at';
    end if;
  end if;

  v_company := case when tg_table_name = 'companies' then (v_row ->> 'id')::uuid
                    else (v_row ->> 'company_id')::uuid end;
  v_deal    := case when tg_table_name = 'deals' then (v_row ->> 'id')::uuid
                    else (v_row ->> 'deal_id')::uuid end;

  insert into public.activity_log (company_id, deal_id, entity_type, entity_id, action, changes, actor_id)
  values (v_company, v_deal, tg_table_name, (v_row ->> 'id')::uuid, v_action, v_changes, auth.uid());
  return null;
end $$;
revoke execute on function public.log_activity() from public, anon, authenticated;
