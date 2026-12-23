# PROGRESS — Vexa Prospect AI

**Última atualização:** 2026-12-23
**Etapa atual:** 13 concluída e aprovada pelo usuário ("pode avançar", 19/12). Próximo: lançamento da prospecção automática (diferenciais revisados → mais leads com nota → WF02 Auditor → "Primeira mensagem automática" + WF05).

| Fase | Status | Validação |
|---|---|---|
| Documentação | Concluída | Aprovada 2026-12-16 |
| Banco de dados | Concluída | Aprovada 2026-12-16 (Checkpoint 2) |
| Fundação CRM | Concluída | Aprovada 2026-12-16 |
| Autenticação | Concluída | Testada pelo usuário (recuperação de senha → login) — Checkpoint 3 aprovado 2026-12-16 |
| Dashboard | Concluída | Aprovada 2026-12-16 |
| Empresas e contatos | Concluída | Testada pelo usuário — Checkpoint 4 aprovado 2026-12-16 |
| Pipeline, tarefas, propostas | Concluída | Testada pelo usuário em produção — Checkpoint 5 aprovado 2026-12-18 |
| Integração n8n | Concluída | Ponta a ponta + WF02 testados em produção — Checkpoint 6 aprovado 2026-12-18 |
| Hunter | Concluída | 1ª busca real OK em produção (19 empresas, 2026-12-18) |
| Deploy VPS | Concluída | No ar em https://crm.vexaflows.com (2026-12-18): HTTPS, login, Supabase e Google Places conectados |
| Camada de IA | Concluída | Chamada real OK em produção (2026-12-18) |
| Auditor | Concluída | Testado pelo usuário em produção — Checkpoint 8 aprovado 2026-12-18 |
| Lead Scoring | Concluída | Idem |
| SDR | Concluída | Testado pelo usuário em produção — Checkpoint 9 aprovado 2026-12-18 |
| Follow-up | Concluída (código + banco) | Aguardando teste em produção |
| Relatórios | Concluída (código + banco) | Aguardando teste em produção |

## Estado atual
- Etapa 0 commitada localmente (`cb581d6`); remoto `origin` configurado, **push pendente** (GitHub não vinculado ao Claude).
- Etapa 1: 8 migrations **aplicadas** (inclui catálogo real: 10 serviços, 5 soluções) no Supabase `ifwgmcwqcvbiswcbzxyi`; validação 33/33 no banco real; banco vazio (sem dados de teste).
- Etapa 1 commitada (`c1d3562`).
- Etapa 2: app Next.js 16.5 com layout, navegação, 8 rotas (módulos ainda vazios, sem dados fictícios), `/api/health` e página de status das integrações. Lint, typecheck e build OK.
- Etapa 2 commitada (`a7c87e6`).
- Etapa 3: login, logout, convite/recuperação via `/auth/confirm`, definir senha, perfil, papéis (Configurações só admin), proxy de sessão, Dashboard com 6 indicadores reais (RPC). 25 testes unitários.
- Etapa 3 commitada (`35cf893`).
- Etapa 4: empresas (lista com busca/filtro/paginação, cadastro, edição, detalhe, arquivar/restaurar, aviso de duplicata por site/telefone, histórico) e contatos (lista geral, adicionar na empresa, editar, arquivar/restaurar). Tipos do banco gerados em `src/types/database.ts`.
- Etapa 4 commitada (`21e05e2`).
- Hunter: migration `hunter` aplicada (google_maps_url, last_run_*, places_usage + places_usage_month); campanhas (lista, nova, detalhe com "Executar busca"), dedup em 3 níveis, controle de cota mensal.
- Etapa 5: Kanban de 12 etapas (arrastar/soltar + "Mover para" no celular; "Perdido" exige motivo), edição de oportunidade, tarefas (filtros, concluir/cancelar/reabrir, atrasadas), propostas (status, envio sincroniza oportunidade), seções na página da empresa. Sem migration nova.
- Etapa 5 aprovada; ajuste "Nova oportunidade" pelo Pipeline (`7a3c610`); histórico com etapas/status em português.
- Etapa 8: migration `ai_layer` aplicada; `src/lib/ai` (contrato, roteador, Claude, custos, orçamento); seção "Inteligência artificial" em Configurações.
- Nenhuma alteração no n8n.
- 2026-12-23: Assistente do CRM com Gemini gratuito (D-101); bot vende solução (D-098), retomadas em dias úteis + cota extra do dia (D-099), novo contato 1 mês depois do silêncio (D-100), nota do site (D-093), abertura "dar antes de pedir" (D-095). 578 testes.
- 2026-12-21 (tarde): descoberta primeiro (D-081), quadro da conversa na ficha da empresa, pausa automática quando a equipe responde + volta sozinho (D-082). 517 testes.
- 2026-12-21: feriados sem envio e intervalo 10–20 min (D-077); sem frase de saída (D-078); playbook de vendas + "só ano que vem" + retomada combinada + agenda sem feriados (D-079). 496 testes.
- 2026-12-20: revisão de segurança (D-076): leitura de sites à prova de DNS rebinding, CSP em produção, GRANT por coluna em conversas/reuniões, token UazAPI em tempo constante. 419/419 testes.

## Bloqueios / decisões pendentes do usuário
0. Pós-deploy (usuário): Supabase Site URL → `https://crm.vexaflows.com`; chave Google Places restrita ao IP `2.25.166.228`.
1. Aceitar convite de `vexaflows@gmail.com` (já promovido a admin). Desativar signup público e ativar proteção de senhas vazadas — ver `supabase/README.md`.
2. GitHub não vinculado ao Claude → push manual ou vincular conta.

## Próxima etapa
Teste da Etapa 11 → Bot WhatsApp (D-037, fase nova) e Auditoria final (Etapa 12 / Checkpoint 10).
