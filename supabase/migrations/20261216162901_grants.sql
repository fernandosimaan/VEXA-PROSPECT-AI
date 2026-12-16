-- Vexa Prospect AI — 005 Permissões explícitas (privilégio mínimo).
-- Projetos Supabase novos não concedem SELECT/INSERT/UPDATE/DELETE automaticamente a
-- anon/authenticated em tabelas criadas pelo postgres, mas concedem TRUNCATE/REFERENCES/TRIGGER.
-- Aqui: zera tudo e concede só o necessário. O RLS continua sendo o filtro de linhas.

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;

-- Dados comerciais (RLS: ativo lê/cria/edita; admin exclui)
grant select, insert, update, delete on
  public.companies, public.contacts, public.campaigns, public.campaign_services,
  public.campaign_leads, public.deals, public.tasks, public.interactions,
  public.outreach_messages, public.proposals,
  public.services, public.integration_settings, public.ai_budgets,
  public.audits, public.lead_scores
to authenticated;

-- Somente leitura / escrita restrita
grant select on public.ai_logs, public.automation_logs, public.activity_log to authenticated;
grant select, insert on public.automation_requests to authenticated;
grant select, update (full_name, role, active, email) on public.profiles to authenticated;

-- Funções usadas por triggers executados com o papel do usuário
grant execute on function public.normalize_domain(text), public.normalize_phone(text)
  to authenticated, service_role;
