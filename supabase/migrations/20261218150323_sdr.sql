-- Vexa Prospect AI — 013 SDR: campos da abordagem, trava após aprovação/envio, histórico resumido.

alter table public.outreach_messages
  add column diagnosis               text,
  add column service_id              uuid references public.services (id) on delete restrict,
  add column qualification_questions jsonb not null default '[]'::jsonb,
  add column next_action             text,
  add column warnings                jsonb not null default '[]'::jsonb,
  add column rejected_reason         text;
create index outreach_service_idx on public.outreach_messages (service_id);

-- Mensagem enviada não muda; mensagem aprovada que for editada volta a rascunho (precisa de nova aprovação).
create or replace function public.outreach_lock()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status = 'sent' and (new.status <> 'sent' or new.content is distinct from old.content
                              or new.subject is distinct from old.subject or new.channel is distinct from old.channel) then
    raise exception 'Mensagem já enviada não pode ser alterada' using errcode = '23514';
  end if;
  if old.status = 'approved' and new.status = 'approved'
     and (new.content is distinct from old.content or new.subject is distinct from old.subject or new.channel is distinct from old.channel) then
    new.status := 'draft';
    new.approved_by := null;
    new.approved_at := null;
  end if;
  if new.status = 'draft' then
    new.approved_by := null;
    new.approved_at := null;
  end if;
  return new;
end $$;
revoke execute on function public.outreach_lock() from public, anon, authenticated;
-- Triggers BEFORE rodam em ordem alfabética (consistency, guard, lock, updated_at); o lock só rebaixa para rascunho.
create trigger outreach_lock before update on public.outreach_messages
  for each row execute function public.outreach_lock();

-- Histórico: abordagem registrada sem o texto inteiro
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
      if v_key not in ('updated_at', 'lead_score', 'scored_at', 'approved_by', 'approved_at', 'sent_at')
         and not (tg_table_name = 'outreach_messages' and v_key not in ('status', 'content', 'channel'))
         and (v_new -> v_key) is distinct from (v_old -> v_key) then
        v_changes := v_changes || jsonb_build_object(
          v_key, jsonb_build_object('old', v_old -> v_key, 'new', v_new -> v_key));
      end if;
    end loop;
    if v_changes = '{}'::jsonb then
      return null;  -- nada relevante mudou
    end if;
    if tg_table_name = 'outreach_messages' and v_changes ? 'content' then
      v_changes := (v_changes - 'content') || jsonb_build_object('content', jsonb_build_object('edited', true));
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
    elsif tg_table_name = 'outreach_messages' then
      v_changes := jsonb_build_object('channel', v_new -> 'channel', 'status', v_new -> 'status');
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
