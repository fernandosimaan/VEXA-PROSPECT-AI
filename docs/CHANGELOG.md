# CHANGELOG

## 2026-12-16 — Etapa 2 (fundação do CRM)
- Next.js 16.5 + TypeScript + Tailwind 4 + ESLint; `output: standalone`.
- Layout com sidebar (desktop) e gaveta (mobile), navegação centralizada, componentes UI base, tema Vexa.
- Clientes Supabase (browser/server), `/api/health`, status das integrações em Dashboard e Configurações.
- `.env.example`: `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
- Logo oficial Vexa Flows (sidebar, header mobile, favicon).

## 2026-12-16 — Etapa 1 (banco)
- 6 migrations aplicadas no Supabase (`foundation`, `core_tables`, `activity_log`, `rls`, `grants`, `hardening`); arquivos renomeados para as versões remotas.
- Catálogo real importado da planilha (migrations `service_catalog`, `seed_service_catalog`; `scripts/gen_catalog.py`). Diretrizes de IA em `docs/PROJECT.md`.
- `vexaflows@gmail.com` promovido a admin.
- `tests/db/validation.sql` (psql), `tests/db/validation_remote.sql` (SQL Editor/MCP), `tests/db/supabase-shim.sql`; guia `supabase/README.md`.
- Docs atualizados: DATABASE, PROGRESS, TESTS.

## 2026-12-16 — Checkpoint 1 aprovado
- D-001 a D-007 aprovadas; D-008 (VPS), D-009 (GitHub público). Projeto Supabase dedicado criado.

## 2026-12-16 — Etapa 0
- Criada estrutura do projeto e documentação permanente (CLAUDE.md, docs/*).
- Criados `.env.example`, `.gitignore`, `README.md`.
