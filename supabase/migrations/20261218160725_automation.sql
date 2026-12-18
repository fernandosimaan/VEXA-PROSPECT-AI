-- Vexa Prospect AI — 014 Integração n8n: operação de teste e índice de consulta.

alter table public.automation_requests drop constraint automation_requests_operation_check;
alter table public.automation_requests add constraint automation_requests_operation_check check (operation in (
  'company.sync', 'campaign.start', 'audit.request', 'score.request',
  'outreach.generate', 'execution.status', 'integration.test'));

create index automation_requests_requested_idx on public.automation_requests (requested_at desc);
