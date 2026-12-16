-- Vexa Prospect AI — 006 Reforço (advisors do Supabase).
-- 1) Funções de permissão saem do schema exposto pela API (public → private).
-- 2) Funções de trigger SECURITY DEFINER sem EXECUTE para papéis da API.
-- 3) Políticas com (select ...) para avaliar uma vez por consulta (initplan).
-- 4) Índices nas FKs restantes.

-- 1) schema privado (não exposto no Data API)
create schema if not exists private;
grant usage on schema private to authenticated, service_role;

alter function public.is_active_user() set schema private;
alter function public.is_admin() set schema private;

create or replace function public.guard_profile_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not private.is_admin()
     and (new.role is distinct from old.role
          or new.active is distinct from old.active
          or new.email is distinct from old.email
          or new.id is distinct from old.id) then
    raise exception 'Somente administradores podem alterar papel, status ou e-mail do perfil'
      using errcode = '42501';
  end if;
  return new;
end $$;

-- 2) triggers não precisam de EXECUTE para disparar
revoke execute on function public.handle_new_user(), public.guard_profile_update(), public.log_activity()
  from public, anon, authenticated;

-- 3) políticas: avaliar helpers/auth.uid() uma vez por consulta
do $$
declare p record; q text; w text;
begin
  for p in select policyname, tablename, qual, with_check from pg_policies where schemaname = 'public' loop
    q := replace(replace(replace(p.qual,
           'is_active_user()', '(select private.is_active_user())'),
           'is_admin()', '(select private.is_admin())'),
           'auth.uid()', '(select auth.uid())');
    w := replace(replace(replace(p.with_check,
           'is_active_user()', '(select private.is_active_user())'),
           'is_admin()', '(select private.is_admin())'),
           'auth.uid()', '(select auth.uid())');
    -- após set schema, pg_policies mostra "private.is_..."; evitar "private.(select private...)"
    q := replace(q, 'private.(select private.', '(select private.');
    w := replace(w, 'private.(select private.', '(select private.');
    if q is not null and w is not null then
      execute format('alter policy %I on public.%I using (%s) with check (%s)', p.policyname, p.tablename, q, w);
    elsif q is not null then
      execute format('alter policy %I on public.%I using (%s)', p.policyname, p.tablename, q);
    elsif w is not null then
      execute format('alter policy %I on public.%I with check (%s)', p.policyname, p.tablename, w);
    end if;
  end loop;
end $$;

-- 4) índices de FKs
create index if not exists ai_budgets_campaign_idx         on public.ai_budgets (campaign_id);
create index if not exists audits_ai_log_idx               on public.audits (ai_log_id);
create index if not exists audits_created_by_idx           on public.audits (created_by);
create index if not exists automation_requests_by_idx      on public.automation_requests (requested_by);
create index if not exists campaigns_created_by_idx        on public.campaigns (created_by);
create index if not exists companies_created_by_idx        on public.companies (created_by);
create index if not exists interactions_created_by_idx     on public.interactions (created_by);
create index if not exists lead_scores_audit_idx           on public.lead_scores (audit_id);
create index if not exists outreach_ai_log_idx             on public.outreach_messages (ai_log_id);
create index if not exists outreach_approved_by_idx        on public.outreach_messages (approved_by);
create index if not exists outreach_contact_idx            on public.outreach_messages (contact_id);
create index if not exists outreach_created_by_idx         on public.outreach_messages (created_by);
create index if not exists proposals_created_by_idx        on public.proposals (created_by);
create index if not exists tasks_created_by_idx            on public.tasks (created_by);
