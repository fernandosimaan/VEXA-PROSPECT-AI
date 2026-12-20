# Banco — aplicação e validação

Projeto: **VEXA PROSPECT AI** · ref `ifwgmcwqcvbiswcbzxyi` · sa-east-1
Status: **10 migrations aplicadas em 2026-12-16** (via conector MCP). Nomes dos arquivos = versões registradas no Supabase.

## Migrations
| Versão | Conteúdo |
|---|---|
| `20261216162519_foundation` | pg_trgm, `set_updated_at`, `profiles`, papéis, trigger de novo usuário |
| `20261216162612_core_tables` | Tabelas dos módulos B–G, normalização, regras de negócio |
| `20261216162624_activity_log` | Histórico (linha do tempo) |
| `20261216162634_rls` | RLS e políticas |
| `20261216162901_grants` | Permissões explícitas (projetos novos não concedem SELECT/INSERT/... automaticamente e concedem TRUNCATE) |
| `20261216163018_hardening` | Helpers de permissão em `private`, triggers sem EXECUTE público, políticas com `(select ...)`, índices de FKs |
| `20261216173021_service_catalog` | `services.deliverables/commercial_model`, `service_bundles`, `service_bundle_items` |
| `20261216173056_seed_service_catalog` | Catálogo real da Vexa (gerado por `scripts/gen_catalog.py`, idempotente) |
| `20261216183025_dashboard_metrics` | RPC `dashboard_metrics()` (security invoker; RLS aplica) |
| `20261216214114_hunter` | `companies.google_maps_url`, `campaigns.last_run_*`, `places_usage`, RPC `places_usage_month()` |
| `20261220024849_documents` | arquivos (bucket privado + tabela documents) |
| `20261220024213_price_ranges` | faixas de preço por serviço + contagem de pedidos de valor |
| `20261220023532_bot_alerts` | controle do aviso de mensagem em conversa humana |
| `20261220021156_bot_consultive` | avaliação do site na conversa + diferenciais editáveis |
| `20261219192926_bot_followup` | contagem de retomadas por conversa |
| `20261219192041_bot_sales` | objeções, horários oferecidos e reunião na conversa |
| `20261219191854_agenda_date_hours` | horário especial por data |
| `20261219185044_tighten_table_privileges` | sem TRUNCATE/TRIGGER/REFERENCES para usuários da API |
| `20261219184850_agenda` | agenda, reuniões (sem sobreposição), credencial do Google |
| `20261219183938_bot_notify_phones` | avisos do bot para vários sócios |
| `20261219170659_function_privileges` | `anon` sem EXECUTE em funções (auditoria, item 6) |
| `20261219140804_bot_service_grants` | permissões da service role nas tabelas do bot (correção; checagem em `tests/db/service_role_check.sql`) |
| `20261218200847_bot` | `bot_settings` (linha única, tudo desligado), `conversations`, `conversation_messages`, `outreach_messages.auto_approved` |
| `20261218193140_reports` | `tasks.suggestion_key`; `deal_reached_stages()`, `followup_suggestions()`, `report_overview()` |
| `20261218160725_automation` | operação `integration.test` em `automation_requests`; índice por data |
| `20261218150323_sdr` | `outreach_messages`: diagnóstico, serviço, perguntas, próxima ação, avisos, motivo de descarte; trava `outreach_lock`; histórico sem texto |
| `20261218144953_auditor` | `lead_scores.created_by`, `companies.lead_score/scored_at` (trigger), insert de audits/lead_scores pelo autor, histórico resumido |
| `20261218140651_ai_layer` | `ai_logs.created_by` + insert pelo autor; RPC `ai_spend(period)` (gasto do dia/mês, fuso de Brasília) |

Novas migrations: criar arquivo em `supabase/migrations/` e aplicar via MCP ou `npx supabase db push` (após `npx supabase link --project-ref ifwgmcwqcvbiswcbzxyi`).

## Validar (não grava nada)
- **SQL Editor / MCP:** executar `tests/db/validation_remote.sql`. O resultado esperado é um **erro proposital** `VALIDACAO_OK: 33 verificações passaram` (o erro desfaz a transação). Qualquer `FALHA:` indica problema.
- **psql:** `psql "<connection string>" -f tests/db/validation.sql` → 34 `OK` e ROLLBACK.

## Usuários
- `vexaflows@gmail.com` — **admin** (convidado em 2026-12-16; aceitar convite por e-mail).
- Novos usuários entram como `sales`. Promover: `update public.profiles set role = 'admin' where email = '...';`

## Autenticação (Etapa 3)
**URL Configuration** (Authentication → URL Configuration)
- Site URL: `https://crm.vexaflows.com` — **enquanto testar localmente**, usar `http://localhost:3000` (os links de e-mail usam o Site URL). Voltar para o domínio no deploy.
- Redirect URLs: `https://crm.vexaflows.com/**`, `http://localhost:3000/**`.

**SMTP próprio** (obrigatório para editar templates): Resend gratuito, domínio `vexaflows.com` verificado no Cloudflare, host `smtp.resend.com:465`, usuário `resend`, senha = API key do Resend (só no painel). Configurado em 2026-12-16.

**Templates de e-mail** (Authentication → Emails → Templates) — configurados em 2026-12-16. Os links precisam apontar para `/auth/confirm` com `token_hash` — o app só consome o token quando a pessoa clica em "Continuar" (evita que antivírus/pré-visualização do e-mail invalidem o link):
- **Invite user** → corpo: `supabase/templates/invite.html` · assunto: `Convite para o Vexa Prospect AI`
- **Reset password** → corpo: `supabase/templates/recovery.html` · assunto: `Redefinir senha — Vexa Prospect AI`

## Configuração manual no painel
1. **Authentication → Sign In / Providers**: desativar "Allow new users to sign up" (cadastro só por convite).
2. **Authentication → Attack Protection**: ativar "Leaked password protection" (advisor de segurança; disponível conforme o plano).

## Teste local
`tests/db/supabase-shim.sql` emula `auth`, papéis e os privilégios padrão de projetos Supabase novos em um Postgres comum. **Nunca aplicar no Supabase.**
