-- Vexa Prospect AI — 003 Histórico (linha do tempo por empresa). Append-only.

create table public.activity_log (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid,           -- sem FK: o histórico sobrevive a exclusões definitivas
  deal_id     uuid,
  entity_type text not null,
  entity_id   uuid not null,
  action      text not null check (action in ('insert', 'update', 'delete', 'stage_change', 'archive', 'unarchive', 'status_change')),
  changes     jsonb not null default '{}'::jsonb,
  actor_id    uuid,
  created_at  timestamptz not null default clock_timestamp()  -- ordena eventos da mesma transação
);
create index activity_log_company_idx on public.activity_log (company_id, created_at desc);
create index activity_log_deal_idx on public.activity_log (deal_id, created_at desc);
create index activity_log_entity_idx on public.activity_log (entity_type, entity_id);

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
      if v_key not in ('updated_at')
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
    v_changes := v_new - 'created_at' - 'updated_at';
  end if;

  v_company := case when tg_table_name = 'companies' then (v_row ->> 'id')::uuid
                    else (v_row ->> 'company_id')::uuid end;
  v_deal    := case when tg_table_name = 'deals' then (v_row ->> 'id')::uuid
                    else (v_row ->> 'deal_id')::uuid end;

  insert into public.activity_log (company_id, deal_id, entity_type, entity_id, action, changes, actor_id)
  values (v_company, v_deal, tg_table_name, (v_row ->> 'id')::uuid, v_action, v_changes, auth.uid());
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['companies', 'contacts', 'deals', 'tasks', 'interactions', 'proposals',
                           'audits', 'lead_scores', 'outreach_messages'] loop
    execute format(
      'create trigger %I after insert or update or delete on public.%I
         for each row execute function public.log_activity()', t || '_activity', t);
  end loop;
end $$;
