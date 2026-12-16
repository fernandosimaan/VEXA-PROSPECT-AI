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

## Fora de escopo (por enquanto)
- Disparo automático de mensagens.
- Leitura de DMs do Instagram sem integração oficial autorizada.
- Scraping de fontes não autorizadas.
