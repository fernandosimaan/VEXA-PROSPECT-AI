# DATABASE — Vexa Prospect AI

> Status: **aplicado no Supabase `ifwgmcwqcvbiswcbzxyi` (8 migrations, 22 tabelas, RLS em todas) e validado 33/33 em 2026-12-16. Aguardando aprovação (Checkpoint 2).**
> Como aplicar/validar: `supabase/README.md`. Fonte da verdade do schema: `supabase/migrations/`.

## Implementado além da tabela de ajustes
- `campaign_services` (tabela de junção) no lugar de `service_ids uuid[]` — mantém FK.
- `ai_logs.execution_time` → `execution_time_ms` (unidade explícita).
- `outreach_messages.subject`; status `sent` só a partir de `approved`; `approved_by/approved_at` preenchidos pelo trigger com o usuário autenticado.
- `ensure_company_consistency()`: em tasks/interactions/proposals/outreach/deals, `company_id` é herdado do deal/contato e não pode divergir.
- `companies`: trigger normaliza nome, e-mail, `website_domain` (`normalize_domain`) e `phone_normalized` (`normalize_phone`, DDI 55 para 10–11 dígitos).
- `audits.version` automático por empresa.
- `deals.closed_at` automático em `won`/`lost`; `tasks.completed_at` automático em `done`.
- `integration_settings` rejeita chaves `api_key/secret/token/password/...` no JSON.
- `activity_log` sem FK (sobrevive a exclusões), alimentado por trigger em 9 tabelas; ações: insert, update, delete, stage_change, archive, unarchive, status_change.
- `profiles.active`; trigger impede não-admin de alterar papel/status/e-mail. Novo usuário entra como `sales`.
- Catálogo: `services` ganhou `deliverables` e `commercial_model`; novas tabelas `service_bundles` (soluções integradas) e `service_bundle_items` (N:N). Seed com os dados reais da planilha (10 serviços, 5 soluções, 18 vínculos).
- **Permissões explícitas** (migration `grants`): `authenticated` só tem os privilégios necessários; `anon` nenhum; TRUNCATE revogado. Toda tabela nova precisa de GRANT na própria migration.
- Helpers `is_active_user()` / `is_admin()` ficam no schema **`private`** (não exposto pela API). Usar `private.is_admin()` em novas políticas, sempre como `(select private.is_admin())`.

## Regras
- PK `uuid` (`gen_random_uuid()`), datas `timestamptz default now()`.
- FKs com `on delete restrict` em dados comerciais (histórico não é apagado em cascata). Exceção: tabelas de junção.
- `updated_at` via trigger `set_updated_at()`.
- Enums via `CHECK` em `text` (mais fácil de evoluir que tipos ENUM).
- JSONB só para estruturas flexíveis (parâmetros de busca, fatos/hipóteses da IA, critérios).
- RLS em todas as tabelas. Índices em FKs e campos de busca.
- Arquivamento (`archived_at`) em vez de delete para empresas e deals.
- Migrations em `supabase/migrations/AAAAMMDDHHMMSS_nome.sql`.

## Tabelas do manual (módulos A–G)
profiles, companies, contacts, campaigns, campaign_leads, audits, lead_scores, services, deals, tasks, interactions, outreach_messages, proposals, ai_logs, automation_logs, integration_settings.

## Ajustes propostos ao modelo do manual

| Tabela | Ajuste | Motivo |
|---|---|---|
| profiles | `id` = FK `auth.users(id)`; `role` CHECK (`admin`,`sales`); trigger cria profile no signup | Vínculo com Auth / permissões |
| companies | + `archived_at`, `do_not_contact bool`, `website_domain`, `phone_normalized`, `notes`; UNIQUE parcial `(source, source_id)`; índices em domain/phone | Arquivamento, deduplicação (Etapa 4.3), pedidos de não contato (6.1) |
| contacts | + `updated_at`, `archived_at` | Edição/histórico |
| campaigns | + `target_quantity`, `service_ids uuid[]` ou tabela `campaign_services`, `updated_at`; `created_by` FK profiles | Campos do formulário 4.1 |
| campaign_leads | UNIQUE `(campaign_id, company_id)` | Evitar duplicidade |
| audits | + `recommended_service_id` FK services, `version int`, `input_hash`, `ai_log_id` | Reuso de análise (Parte 14.5), rastreio de custo |
| lead_scores | + `deterministic_score`, `ai_score`, `audit_id` | Separar pontuação determinística e subjetiva (5.3) |
| services | + `updated_at` | — |
| deals | `stage` CHECK com as 12 etapas; + `contact_id`, `archived_at`, `closed_at`, `lost_reason` | Pipeline 2.3, receita fechada |
| tasks | + `updated_at`, `completed_at`, `created_by`; `status` CHECK (`pending`,`done`,`cancelled`); `priority` CHECK | Etapa 2.4 |
| interactions | + `contact_id`, `created_by` | Histórico por contato |
| outreach_messages | + `deal_id`, `audit_id`, `contact_id`, `ai_log_id`; `status` CHECK (`draft`,`approved`,`rejected`,`sent`) | Aprovação humana (5.4) |
| proposals | + `updated_at`, `notes`; `status` CHECK | — |
| ai_logs | + `company_id`, `campaign_id`, `error_message`, `request_id` | Limite de gasto por campanha (5.5) |
| automation_logs | + `request_id`, `payload jsonb`, `started_at`, `finished_at` | Rastreio de execuções |

## Tabelas novas propostas

| Tabela | Campos principais | Motivo |
|---|---|---|
| `automation_requests` | id, operation, payload, status (`pending`,`running`,`done`,`error`), idempotency_key UNIQUE, requested_by, requested_at, finished_at, result | Controle de duplicidade e consulta de execução (3.2) |
| `activity_log` | id, company_id, deal_id, entity_type, entity_id, action, changes jsonb, actor_id, created_at | Linha do tempo (2.6) via triggers |
| `ai_budgets` | id, scope (`global`,`campaign`), campaign_id, period (`day`,`month`), limit_usd | Limite de gasto (5.5) |

## Etapas do pipeline (deals.stage)
`new_lead, analyzing, qualified, outreach_ready, contacted, replied, meeting_scheduled, meeting_done, proposal_sent, negotiation, won, lost`

## RLS (single-tenant)
- Usuário autenticado com profile ativo: SELECT/INSERT/UPDATE em dados comerciais.
- DELETE: só `admin` (e preferir arquivamento).
- `services`, `integration_settings`, `ai_budgets`: escrita só `admin`.
- `ai_logs`, `automation_logs`, `automation_requests`: escrita só service role; leitura autenticada.

## Validação (Parte 3.4) — a executar na Etapa de banco
Criar empresa → contato → campanha → vínculo → auditoria → score → deal → tarefa → atualizar deal → consultar histórico.
