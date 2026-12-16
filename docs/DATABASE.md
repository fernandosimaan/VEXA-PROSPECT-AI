# DATABASE — Vexa Prospect AI

> Status: **modelo base do manual + ajustes propostos. Aguardando aprovação (Checkpoint 2).**
> Nada foi aplicado em nenhum banco.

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

## RLS (proposta inicial, single-tenant)
- Usuário autenticado com profile ativo: SELECT/INSERT/UPDATE em dados comerciais.
- DELETE: só `admin` (e preferir arquivamento).
- `services`, `integration_settings`, `ai_budgets`: escrita só `admin`.
- `ai_logs`, `automation_logs`, `automation_requests`: escrita só service role; leitura autenticada.

## Validação (Parte 3.4) — a executar na Etapa de banco
Criar empresa → contato → campanha → vínculo → auditoria → score → deal → tarefa → atualizar deal → consultar histórico.
