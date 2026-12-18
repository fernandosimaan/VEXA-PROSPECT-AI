# DEVELOPMENT PLAN — Vexa Prospect AI

Cada etapa termina com teste, atualização de PROGRESS/CHANGELOG/TESTS e pedido de aprovação. Commit após aprovação.

| # | Etapa | Entregas principais | Checkpoint |
|---|---|---|---|
| 0 | Documentação | CLAUDE.md, docs/*, estrutura de pastas | 1 — Arquitetura e stack |
| 1 | Banco de dados | Migrations, FKs, índices, triggers, RLS, seed de `services`, script de validação 3.4 | 2 — Modelo do banco |
| 2 | Fundação CRM | Next.js, TS, Tailwind, ESLint, layout, sidebar, navegação, componentes, clientes Supabase | — |
| 3 | Autenticação + Dashboard | Login/logout, middleware, perfil, papéis, 6 cards com dados reais | 3 — Auth e segurança |
| 4 | CRM: empresas e contatos | CRUD, arquivamento, busca, filtros, paginação | 4 — CRM básico |
| 5 | CRM: pipeline, tarefas, propostas, histórico | Kanban 12 etapas, tarefas, propostas, timeline | 5 — Pipeline e tarefas |
| 6 | Integração n8n | Cliente, webhooks HMAC, `automation_requests`, logs, fluxo simples empresa | 6 — Integração n8n |
| 7 | Hunter | Campanhas, Google Places, normalização, deduplicação, gravação | 7 — Pesquisa de empresas |
| 8 | Camada de IA | Contrato, router, Claude, schemas, logs, custos, limites | 8 — Agentes de IA |
| 9 | Auditor + Lead Scoring | Análise com fatos/hipóteses/fontes, score determinístico + IA | 8 |
| 10 | SDR | Rascunhos, aprovação humana | 9 — SDR e abordagens |
| 11 | Follow-up + Relatórios | Oportunidades paradas, sugestões, relatórios, custos IA | — |
| 11b | Bot WhatsApp (D-037) | n8n + Z-API/UazAPI + Gemini: 1ª mensagem automática, conversa (texto/áudio/imagem), catálogo, transferência para humano, salvaguardas | Novo checkpoint |
| 12 | Auditoria final | Relatório priorizado, correções autorizadas | 10 — Sistema completo |

## Testes por camada
- Banco: script SQL de validação (transação + rollback) e testes de RLS com usuários distintos.
- App: Vitest (serviços, validação, dedup), Playwright (fluxos críticos) a partir da etapa 3.
- Integrações: chamadas reais de baixo volume, registradas em TESTS.md.
