# PROJECT — Vexa Prospect AI

## Objetivo
Plataforma própria da Vexa Flows que une CRM, prospecção automatizada e inteligência comercial com IA, desenvolvida de forma incremental, documentada e controlada pelo usuário.

## Usuários
Equipe interna da Vexa Flows (uso single-tenant). Perfis previstos: `admin`, `sales` (a confirmar).

## Funcionalidades (critério de conclusão)
1. Cadastrar e administrar empresas (com arquivamento).
2. Gerenciar contatos.
3. Pipeline de oportunidades (Kanban, 12 etapas).
4. Tarefas.
5. Propostas.
6. Campanhas de prospecção.
7. Pesquisa automática de empresas (Google Places).
8. Deduplicação de empresas.
9. Análise de empresas com IA (Auditor).
10. Classificação de leads (Lead Scoring).
11. Recomendação de serviços da Vexa.
12. Abordagens personalizadas (SDR) — sempre como rascunho.
13. Registro de aprovações e interações.
14. Acompanhamento de negociações.
15. Relatórios comerciais.
16. Controle de custos de IA.
17. Operação com n8n e Supabase.
18. Troca de provedor de IA sem alterar lógica comercial.

## Princípios
- CRM funciona 100% sem IA/automação (Fase 2).
- Nenhum dado inventado: fatos separados de hipóteses, com fontes.
- Humano aprova toda comunicação externa.
- Usuário mantém controle de arquitetura, banco, custos, credenciais e integrações.

## Catálogo comercial (fonte da verdade: `public.services` e `public.service_bundles`)
10 serviços e 5 soluções integradas, importados de `catalogo_servicos_vexa_flows.xlsx` (base: vexaflows.com, 16/12/2026). Reimportar: `python3 scripts/gen_catalog.py <xlsx>` gera o SQL idempotente.

## Diretrizes para os agentes de IA (do catálogo)
- Tratar os serviços como catálogo de capacidades; recomendar **somente com evidência** de necessidade no contexto da empresa.
- Público descrito por necessidade operacional/comercial, não por segmento econômico.
- Nunca afirmar que a empresa tem um problema sem evidência: registrar **sinais observados** e **hipóteses** separadamente.
- Sugerir um serviço principal e, só com justificativa, complementares. Evitar oferecer tudo a todos.
- Não citar preços, prazos ou limites: definidos após diagnóstico e validação de escopo.
- Integrações dependem de APIs, permissões e plataformas de cada cliente — não prometer.

## Indicadores do Dashboard (`public.dashboard_metrics()`)
| Card | Definição |
|---|---|
| Total de empresas | `companies` não arquivadas |
| Leads ativos | empresas não arquivadas com status `new` ou `qualified` e sem "não contatar" |
| Negociações | `deals` não arquivados fora de `won`/`lost`; valor = `proposal_value` ou, na falta, `estimated_value` |
| Tarefas pendentes | `tasks` com status `pending` (destaque para vencidas) |
| Propostas em aberto | `proposals` em `draft` ou `sent` (soma de `value`) |
| Receita fechada | soma de `proposal_value` (ou `estimated_value`) dos deals `won`, inclusive arquivados |

## Acesso e papéis
- Cadastro somente por convite (signup público desativado no Supabase).
- `admin`: tudo + Configurações e status das integrações. `sales`: CRM completo, sem Configurações.
- Usuário com `profiles.active = false` é desconectado e não acessa dados (RLS).

## Fora de escopo (por enquanto)
- Disparo automático de mensagens.
- Leitura de DMs do Instagram sem integração oficial autorizada.
- Scraping de fontes não autorizadas.
