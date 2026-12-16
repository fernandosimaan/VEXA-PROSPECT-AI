-- Vexa Prospect AI — 004 Row Level Security.
-- Modelo single-tenant: usuário autenticado com profile ativo opera os dados comerciais;
-- exclusão definitiva só por admin; logs e automações escritos só pelo service role.

-- RLS em todas as tabelas
do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'companies', 'contacts', 'services', 'campaigns', 'campaign_services',
    'campaign_leads', 'ai_logs', 'audits', 'lead_scores', 'deals', 'tasks', 'interactions',
    'outreach_messages', 'proposals', 'automation_requests', 'automation_logs',
    'integration_settings', 'ai_budgets', 'activity_log'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Dados comerciais: ler/criar/editar = usuário ativo; excluir = admin
do $$
declare t text;
begin
  foreach t in array array[
    'companies', 'contacts', 'campaigns', 'campaign_services', 'campaign_leads',
    'deals', 'tasks', 'interactions', 'outreach_messages', 'proposals'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.is_active_user())', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_active_user())', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_active_user()) with check (public.is_active_user())', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_admin())', t || '_delete', t);
  end loop;
end $$;

-- Catálogos/configurações e resultados de IA: ler = ativo; escrever = admin (IA grava via service role)
do $$
declare t text;
begin
  foreach t in array array['services', 'integration_settings', 'ai_budgets', 'audits', 'lead_scores'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.is_active_user())', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_admin())', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_admin()) with check (public.is_admin())', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_admin())', t || '_delete', t);
  end loop;
end $$;

-- Logs: somente leitura para usuários; escrita via service role
create policy ai_logs_select on public.ai_logs for select to authenticated using (public.is_active_user());
create policy automation_logs_select on public.automation_logs for select to authenticated using (public.is_active_user());
create policy activity_log_select on public.activity_log for select to authenticated using (public.is_active_user());

-- Solicitações de automação: usuário cria em seu nome e consulta; n8n/servidor atualiza via service role
create policy automation_requests_select on public.automation_requests
  for select to authenticated using (public.is_active_user());
create policy automation_requests_insert on public.automation_requests
  for insert to authenticated with check (public.is_active_user() and requested_by = auth.uid() and status = 'pending');

-- Perfis: equipe vê a equipe; cada um edita o próprio (papel/status protegidos por trigger); admin edita todos
create policy profiles_select on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_active_user());
create policy profiles_update on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- anon não acessa nada do schema public
revoke all on all tables in schema public from anon;
