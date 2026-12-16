# ARCHITECTURE — Vexa Prospect AI

> Status: **aprovada (Checkpoint 1, 2026-12-16)**

## Componentes

| Componente | Tecnologia | Responsabilidade |
|---|---|---|
| CRM (web + API) | Next.js 16.5 (App Router, Cache Components), TypeScript, Tailwind 4, `@supabase/ssr`, lucide-react (Zod quando houver formulários) | Interface, regras de negócio, API interna, camada de IA |
| Banco/Auth | Supabase (Postgres 17, Auth, RLS) | Dados, autenticação, permissões, histórico |
| Orquestração | n8n (VPS existente) | Agendamento, campanhas, Google Places, filas, follow-ups, relatórios |
| IA | `src/services/ai/*` (Claude primeiro; OpenAI/Gemini depois) | Auditor, Scoring subjetivo, SDR, análise de respostas |

## Fluxo

```text
Usuário ─► Next.js (UI + server actions)
              │  anon key + sessão (RLS)
              ▼
           Supabase ◄──────────────┐
              ▲                    │ service role (só servidor)
              │                    │
   Next.js API interna ◄── n8n ────┘
   /api/internal/*         (webhooks autenticados, Google Places,
   (IA, validação,          agendamentos)
    custos, logs)
              │
              ▼
     AI Router ─► Claude | OpenAI | Gemini
```

### Direção das chamadas
1. **CRM → n8n**: o CRM grava um registro em `automation_requests` e chama o webhook do n8n com `{request_id, operation, payload, requested_at}` + assinatura HMAC (`N8N_WEBHOOK_SECRET`).
2. **n8n → CRM**: para tarefas de IA, o n8n chama `/api/internal/ai/*` (autenticado por segredo). A IA roda no app, não no n8n.
3. **n8n → Supabase**: grava resultados com service role (credencial no n8n) e atualiza `automation_requests`.
4. **CRM** lê o resultado do Supabase.

### Por que a IA fica no app e não no n8n (ver D-003)
- Um único ponto de contrato, validação de schema (Zod), logs de custo e limite de gasto.
- Código TypeScript testável e versionado; n8n fica só com orquestração.

## Estrutura de pastas (alvo)

```text
vexa-prospect-ai/
├── CLAUDE.md
├── docs/
├── src/
│   ├── app/                 # rotas (App Router)
│   │   ├── (auth)/login
│   │   ├── (app)/...        # rotas protegidas
│   │   └── api/internal/    # endpoints para n8n
│   ├── components/
│   ├── lib/
│   │   ├── supabase/        # client.ts (browser), server.ts, health.ts; admin.ts (service role) na Etapa 6
│   │   └── validation/      # schemas Zod
│   ├── services/
│   │   ├── ai/              # ai-provider, ai-router, claude, openai, gemini, schemas, usage-tracker
│   │   ├── dedup/           # normalização e deduplicação (código convencional)
│   │   └── n8n/             # cliente de integração
│   └── types/               # tipos gerados do Supabase
├── supabase/migrations/     # SQL versionado
├── n8n/01-pesquisa ... 07-relatorios/   # exports JSON
├── scripts/
└── tests/                   # Vitest (unit/integração) + Playwright (E2E, depois)
```

## Segurança
- Browser usa apenas `NEXT_PUBLIC_SUPABASE_URL` + anon/publishable key; RLS protege os dados.
- `admin.ts` com service role marcado `server-only`.
- Proxy Next.js (`src/proxy.ts`, ex-middleware) renova sessão e protege rotas `(app)` — Etapa 3.
- Endpoints `/api/internal/*`: segredo compartilhado + verificação de timestamp (anti-replay) + idempotência por `request_id`.
- Credenciais de integrações nunca em `integration_settings` (só config não sensível).

## Hospedagem (D-008)
Mesmo VPS do n8n: container Docker do Next.js (`output: standalone`) atrás do proxy reverso existente, com HTTPS. Detalhes na etapa de deploy.

## Frontend (Etapa 2)
- Rotas do app no grupo `src/app/(app)/` com `AppShell` (sidebar fixa ≥1024px; gaveta no mobile).
- Navegação centralizada em `src/lib/navigation.ts` (rótulo, ícone, etapa de entrega).
- Componentes base em `src/components/ui/`: Button, Card, Badge, PageHeader, EmptyState, Skeleton.
- Tema em `src/app/globals.css` (`@theme`): `brand-*` (roxo/violeta), `accent-*` (amarelo), `surface/ink/muted/line`.
- `/api/health`: verifica Supabase (`/auth/v1/health`) — 200 ok / 503 degradado; para healthcheck do Docker/proxy.
