# DECISIONS — Vexa Prospect AI

Formato: ID · data · status · decisão · motivo.

## Checkpoint 1 — aprovado pelo usuário em 2026-12-16
D-001 a D-007 aprovadas. Respostas às pendências:
- Supabase dedicado criado: **VEXA PROSPECT AI**, ref `ifwgmcwqcvbiswcbzxyi`, sa-east-1, plano Free (Nano), org "Vexa Flows".
- **D-008** · Hospedagem do CRM no mesmo VPS do n8n (Docker + proxy reverso).
- **D-009** · Repositório: `github.com/fernandosimaan/VEXA-PROSPECT-AI` (**público** — nunca commitar segredos).
- Papéis: `admin` e `sales` (D-007).

## Decisões (histórico)

**D-001 · 2026-12-16 · aprovada** — Projeto Supabase **dedicado** ao Vexa Prospect AI.
Motivo: o único projeto existente é do Agente Financeiro; misturar dados comerciais e financeiros complica RLS, backups e custos. Criação pelo usuário (ou por mim, com autorização — pode gerar custo no plano).

**D-002 · 2026-12-16 · aprovada** — Next.js App Router + `@supabase/ssr`, Zod para validação, Vitest/Playwright para testes.
Motivo: stack do manual; SSR com sessão em cookie protege rotas e mantém service role no servidor.

**D-003 · 2026-12-16 · aprovada** — Camada de IA dentro do app (`src/services/ai`), exposta ao n8n por `/api/internal/ai/*`. n8n só orquestra.
Motivo: contrato único, validação de schema, log de custo e limite de gasto em um só lugar; código testável.

**D-004 · 2026-12-16 · aprovada** — Enums como `text + CHECK`; arquivamento por `archived_at`; FKs `on delete restrict`.
Motivo: evolução simples via migration e preservação de histórico.

**D-005 · 2026-12-16 · aprovada** — Tabelas extras `automation_requests`, `activity_log`, `ai_budgets` e colunas de apoio (ver DATABASE.md).
Motivo: requisitos do próprio manual (idempotência, linha do tempo, limite de gasto, dedup, não contato) não cobertos pelo modelo base.

**D-006 · 2026-12-16 · aprovada** — Webhooks com HMAC-SHA256 + timestamp + `request_id` idempotente. Workflows novos com prefixo `VPA_` no n8n.
Motivo: segurança e separação dos workflows Vexa já ativos.

**D-007 · 2026-12-16 · aprovada** — Single-tenant com papéis `admin` e `sales`.
Motivo: uso interno da Vexa Flows.

## Etapa 1
**D-010 · 2026-12-16 · implementada** — Permissões de tabela concedidas explicitamente por migration (privilégio mínimo), sem depender dos padrões do Supabase.
Motivo: projeto novo não concede SELECT/INSERT/UPDATE/DELETE aos papéis da API e concede TRUNCATE (que ignora RLS).

**D-011 · 2026-12-16 · implementada** — Funções auxiliares de RLS no schema `private`; políticas usam `(select ...)`.
Motivo: advisors do Supabase (não expor via `/rpc`; avaliar uma vez por consulta).

## Pendentes
_(nenhuma)_
