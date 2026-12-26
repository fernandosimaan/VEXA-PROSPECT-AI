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

## Etapa 2
**D-012 · 2026-12-16 · implementada** — Chave **publicável** (`sb_publishable_…`) via `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` no lugar da anon key legada.
Motivo: padrão atual do Supabase, rotação independente.

**D-013 · 2026-12-16 · implementada** — Next.js 16.5 com Cache Components + Partial Prefetching (padrão do create-next-app) e `output: "standalone"`.
Motivo: versão atual; standalone para Docker no VPS. Consequência: `NEXT_PUBLIC_*` precisa estar presente no build da imagem.

**D-014 · 2026-12-16 · implementada** — Dependências adicionadas: `@supabase/supabase-js`, `@supabase/ssr` (cliente com sessão em cookie), `lucide-react` (ícones), `server-only` (impede importar código de servidor no navegador). Sem biblioteca de componentes: UI própria em `src/components/ui`.
Motivo: mínimo necessário; menos dependências para manter.

**D-015 · 2026-12-16 · implementada** — Fonte do sistema (sem Google Fonts). Logo oficial em `public/brand/` (ícone com fundo transparente extraído da arte enviada; favicon em `src/app/icon.png`).
Motivo: build sem dependência de rede externa.

**D-016 · 2026-12-16 · em configuração** — Domínio do CRM: `crm.vexaflows.com` (registro A no Cloudflare → VPS `2.25.166.228`).
Supabase Auth: Site URL `https://crm.vexaflows.com`; Redirect URLs `https://crm.vexaflows.com/**` e `http://localhost:3000/**`.

## Etapa 3
**D-017 · 2026-12-16 · implementada** — Autenticação: e-mail + senha (Supabase Auth), cadastro só por convite. Links de e-mail via `token_hash` em `/auth/confirm`, consumidos só no clique em "Continuar" (POST). Sessão renovada no `src/proxy.ts` com `getClaims()`; páginas e ações revalidam no servidor.
Motivo: evita links "expirados" por pré-visualização de e-mail (problema observado no 1º convite) e segue o padrão SSR do Supabase.

**D-018 · 2026-12-16 · implementada** — Indicadores via RPC `dashboard_metrics()` SECURITY INVOKER (uma consulta, RLS aplica).
Motivo: PostgREST não agrega por padrão; evita trazer linhas ao app; mesmas regras de acesso.

**D-019 · 2026-12-16 · implementada** — Dependências: `zod` (validação de formulários/respostas), `vitest` + `@types/node@22` (testes unitários). Cabeçalhos de segurança HTTP em `next.config.ts`.

## Etapa 4
**D-020 · 2026-12-16 · implementada** — Tipos TypeScript gerados do banco (`src/types/database.ts`) e clientes Supabase tipados. Regenerar após cada migration.

**D-021 · 2026-12-16 · implementada** — Duplicatas no cadastro manual: aviso (não bloqueio) quando já existe empresa com o mesmo domínio ou telefone normalizado; o usuário confirma "Salvar mesmo assim". Normalização em TS idêntica à do banco (testada). O bloqueio rígido continua só para `(source, source_id)`.

**D-022 · 2026-12-16 · implementada** — Exclusão de empresas/contatos pela interface = **arquivamento** (`archived_at`). Exclusão definitiva fica para admin via SQL conforme política de retenção.

**D-023 · 2026-12-16 · implementada** — Leituras de rota (`usePathname`) em componentes dentro de `<Suspense>` (exigência do Cache Components para rotas dinâmicas como `/empresas/[id]`).

**D-024 · 2026-12-16 · aprovada pelo usuário** — Ordem ajustada: Hunter (Google Places) antes do Pipeline (Etapa 5) e do n8n (Etapa 6). Primeira versão roda no próprio CRM (botão "Executar busca"); agendamento via n8n depois.
Motivo: gerar leads reais cedo e economizar tokens; a base necessária (empresas, dedup, normalização) já existe.

**D-025 · 2026-12-16 · decisão do usuário (risco aceito)** — Hunter grava nome, endereço, telefone e site vindos da Google Places API no CRM.
Contexto: as políticas da Places API permitem guardar só o place ID por tempo indeterminado e orientam a não copiar/salvar nomes e endereços. O usuário foi informado e optou por gravar tudo (risco de suspensão da chave/conta). Mitigações: link "Google Maps" em cada empresa encontrada, origem identificada (`source = google_places`), field mask mínimo.

**D-026 · 2026-12-16 · implementada** — Hunter v1 no próprio CRM: Text Search (New) com telefone/site (SKU Enterprise, 1.000 req/mês grátis), até 60 empresas por campanha (3 páginas), teto mensal `HUNTER_MONTHLY_REQUEST_LIMIT` (padrão 900) controlado por `places_usage`. Deduplicação: ID Google → domínio → telefone (nunca só por nome). Fechadas permanentemente são ignoradas.

**D-027 · 2026-12-16 · implementada** — Deploy: imagem Docker multi-stage (node:22-alpine, usuário não-root, standalone), `deploy/docker-compose.yml` reutilizando o Traefik do n8n (rede externa + certresolver existentes), `deploy/atualizar.sh` (git pull + build + up). Healthcheck do container em `/login` (não depende do Supabase, para o Traefik não tirar o CRM do ar por instabilidade externa).

## Etapa 5
**D-028 · 2026-12-18 · implementada** — Kanban com HTML5 drag-and-drop nativo + `useOptimistic` (sem biblioteca nova) e seletor "Mover para" em telas pequenas. Mover para "Perdido" abre a edição (motivo obrigatório).

**D-029 · 2026-12-18 · implementada** — Proposta marcada como "Enviada" grava `sent_at`, copia o valor para a oportunidade e a move para "Proposta enviada" **somente** se ela ainda estiver numa etapa anterior (nunca regride).

**D-030 · 2026-12-18 · combinado** — Com o CRM em produção, cada etapa é publicada no `main` para o usuário testar em crm.vexaflows.com; o checkpoint é registrado após o teste.

## Etapa 8 — Camada de IA
**D-031 · 2026-12-18 · implementada** — Contrato único `AiProvider` + roteador (`src/lib/ai/core.ts`). Quem chama (Auditor, Scoring, SDR) só usa `runAi()`; trocar Claude por OpenAI/Gemini é configuração (`AI_PROVIDER`, `AI_PROVIDER_<TAREFA>`). Só o Claude está implementado; os outros retornam "não configurado" (nada simulado).
Motivo: requisito do manual (provedores substituíveis) sem gastar tokens com código que ainda não será usado.

**D-032 · 2026-12-18 · implementada** — Claude via `fetch` na Messages API, sem SDK. Saída estruturada por ferramenta com `tool_choice` forçado + validação zod; saída fora do formato é descartada (não grava resultado) e registrada como erro.
Motivo: nenhuma dependência nova; resposta sempre validada antes de entrar no CRM.

**D-033 · 2026-12-18 · implementada** — Modelos padrão por custo: Lead Scoring e teste = `claude-haiku-5-5` (US$ 0,10/0,50 por milhão); Auditor e SDR = `claude-sonnet-5-5` (US$ 2/10). Troca por env `AI_MODEL_<TAREFA>`.

**D-034 · 2026-12-18 · implementada** — Orçamento: limite mensal global (padrão US$ 10 via `AI_MONTHLY_BUDGET_USD`, editável em Configurações) e diário opcional, em `ai_budgets`. Antes de cada chamada calcula-se o **pior caso** (entrada estimada + saída máxima); se passar do limite, bloqueia sem chamar. Custo real registrado em `ai_logs` (inclusive em falhas que consumiram tokens). Uma nova tentativa automática só para 429/529/5xx.

**D-035 · 2026-12-18 · implementada** — `ai_logs` gravado pelo próprio usuário da sessão (RLS: autor = `auth.uid()`, sem update/delete), como `places_usage`. Service role continua fora do app.

**D-036 · 2026-12-18 · decisão do usuário** — Orçamento de IA ≈ R$ 30/mês, sem limite diário. Gravado como **US$ 5,00/mês** em `ai_budgets` (dólar ≈ R$ 5,55 em 18/12/2026; folga para IOF/spread do cartão). Todas as tarefas passam a usar `claude-haiku-5-5` por padrão (substitui D-033); Sonnet fica opcional por env. Observação: a assinatura Claude Pro **não** cobre a API — créditos da API são pagos à parte no console.

**D-037 · 2026-12-18 · escopo definido pelo usuário (a implementar após SDR + n8n)** — Bot de atendimento no WhatsApp, ponta a ponta, orquestrado pelo n8n:
- Canal: API não oficial (Z-API ou UazAPI — confirmar qual). Risco aceito: banimento do número → usar número dedicado, não o principal.
- IA da conversa: **Gemini** (entende áudio e imagem nativamente; mais barato). Claude segue no Auditor/Scoring/SDR.
- 1ª mensagem: **totalmente automática** (exceção à regra "rascunho + aprovação humana" do manual, por decisão do usuário), personalizada pelo SDR a partir da auditoria.
- O bot se apresenta como agente de IA da Vexa, mostra o catálogo, tira dúvidas e qualifica; **transfere para o humano** ao surgir preço, prazo, desconto, negociação, reclamação ou pedido de falar com pessoa.
- Salvaguardas obrigatórias: limite diário de envios (começar baixo e subir aos poucos), intervalo aleatório entre envios, horário comercial, respeitar `do_not_contact`, opt-out por palavra ("SAIR") que marca não contatar, um único primeiro contato por empresa, tudo registrado em `interactions`, botão de pausar o bot.
- Fila de envio distribuída ao longo do dia (detalhe combinado com o usuário em 2026-12-18):
  - uma mensagem por vez, nunca em paralelo; intervalo aleatório (ex.: 4–12 min) entre primeiros contatos;
  - janela 9h–18h (seg–sex), com pausa no almoço; nada em feriados/fim de semana;
  - aquecimento do número: semana 1 ≈ 10/dia, semana 2 ≈ 20/dia, depois até ~40/dia (configurável em Configurações);
  - "digitando…" proporcional ao tamanho do texto e leve atraso antes das respostas;
  - texto sempre personalizado por empresa (nunca a mesma mensagem idêntica); sem link na 1ª mensagem;
  - não responder conversas de leads em sequência rápida demais: respostas têm prioridade sobre novos contatos;
  - freio automático: pausa os novos contatos se muitas mensagens falharem, se a taxa de "SAIR"/bloqueio subir ou se a API indicar restrição; avisa o usuário;
  - leads só com telefone celular válido (WhatsApp); fixos são ignorados.

## Etapa 9 — Auditor + Lead Scoring
**D-038 · 2026-12-18 · implementada** — Fontes do Auditor: cadastro no CRM + site próprio da empresa lido pelo servidor (página inicial + até 2 internas: sobre/contato/serviços). Instagram/Facebook/Linktree/WhatsApp não são lidos (só o link é considerado). Proteção SSRF: só http/https nas portas 80/443, DNS checado contra IPs internos a cada redirecionamento, 10 s e 1,5 MB por página.

**D-039 · 2026-12-18 · implementada** — Anti-alucinação: a IA só pode citar IDs de fonte fornecidos e serviços do catálogo por código (S1…); fatos com fonte inventada e serviços fora do catálogo são descartados antes de gravar. Hipóteses ficam separadas de fatos.

**D-040 · 2026-12-18 · implementada** — Reaproveitamento: hash SHA-256 de (instruções + dados enviados). Se igual ao da última análise, não chama a IA (custo zero); botão "Refazer" força.

**D-041 · 2026-12-18 · implementada** — Nota do lead = 40% regras fixas (celular 30, site no ar 20, HTTPS 5, Instagram 15, e-mail 10, WhatsApp/formulário no site 10, endereço 5, segmento 5) + 60% aderência estimada pela IA. "Não contatar" zera. Faixas: ≥70 quente, 45–69 morno, <45 frio. Nota copiada para `companies.lead_score` (trigger) para ordenar a lista.

**D-042 · 2026-12-18 · implementada** — Análises e notas gravadas pelo usuário da sessão (RLS: autor = `auth.uid()`); alterar/excluir só admin. Histórico registra só versão/nota (não o conteúdo inteiro).

## Etapa 10 — SDR
**D-043 · 2026-12-18 · implementada** — SDR gera, a partir da última auditoria: diagnóstico interno, serviço principal (código do catálogo), assunto (e-mail), mensagem, 3–5 perguntas de qualificação e próxima ação. Canal sugerido pelos dados: celular → WhatsApp; e-mail → e-mail; só fixo → roteiro de ligação (o usuário pode trocar).

**D-044 · 2026-12-18 · implementada** — Fluxo humano: rascunho → aprovar/descartar → enviar pelo próprio WhatsApp/e-mail (link pronto wa.me/mailto ou copiar) → "Marcar como enviada". Nenhum envio automático nesta etapa (o envio automático fica para o bot, D-037). Banco garante: aprovação com autor, envio só de aprovada, "não contatar" bloqueia, mensagem aprovada editada volta a rascunho, enviada imutável.

**D-045 · 2026-12-18 · implementada** — Pipeline acompanha a abordagem: aprovar leva a oportunidade aberta para "Abordagem preparada"; marcar enviada leva para "Contato realizado" (cria a oportunidade se não houver) e registra a interação de saída. Nunca volta etapa.

**D-046 · 2026-12-18 · implementada** — Avisos automáticos para o revisor (sem bloquear): link, preço/percentual/garantia, texto longo para WhatsApp, marcador [nome]. Histórico guarda só canal/status (não o texto).

## Etapa 6 — Integração n8n
**D-047 · 2026-12-18 · implementada** — O n8n só orquestra (agenda e chama); toda regra de negócio fica no CRM. O n8n chama `/api/internal/v1` e o CRM grava no Supabase com a service role (só no servidor). Substitui o item "n8n → Supabase com service role" da arquitetura: a chave mais poderosa fica em um lugar só.
Motivo: uma fonte de verdade (mesmo código da tela, já testado), menos credenciais espalhadas.

**D-048 · 2026-12-18 · implementada** — Autenticação por segredo compartilhado no header `x-vexa-key` (≥ 32 caracteres, comparação em tempo constante, HTTPS) em vez de HMAC. No n8n o segredo fica numa credencial criptografada (Header Auth); HMAC exigiria o segredo em texto no workflow. Proteção contra repetição: `request_id` único (idempotência) — o mesmo pedido nunca executa duas vezes.

**D-049 · 2026-12-18 · implementada** — Refatoração sem mudar comportamento: Hunter, Auditor e SDR viraram funções com o cliente do banco injetado (`run.ts`), usadas pelos botões (sessão do usuário) e pela API interna (service role, autor nulo = automação). Lotes com no máximo 10 itens por chamada; param ao bater orçamento/configuração.

**D-050 · 2026-12-18 · implementada** — Workflows criados inativos no n8n (prefixo `VPA_`): WF00 teste, WF02 Auditor (dias úteis 9–17h, 5 por hora), WF04 SDR (10h e 15h, até 5 rascunhos de leads com nota ≥ 70). Hunter agendado fica para depois: repetir a mesma busca traz as mesmas 60 empresas; precisa de campanhas com várias regiões/termos. Observado: o Agente Financeiro usa **UazAPI** — candidata natural para o bot (D-037).

## Etapa 11 — Follow-up e relatórios
**D-051 · 2026-12-18 · implementada** — Follow-up por regras fixas no banco (`followup_suggestions()`, sem IA): abordagem enviada sem resposta há 3+ dias; oportunidade parada além do prazo da etapa (novo/análise 7 d, qualificado 5, abordagem preparada 3, contato 5, respondeu 2, reunião marcada 7, reunião feita 3, proposta 5, negociação 7); rascunho esperando 2+ dias; proposta sem retorno 5+ dias ou vencendo em 3; lead quente (≥ 70) sem abordagem. Exclui "não contatar" e arquivadas.

**D-052 · 2026-12-18 · implementada** — Sugestão vira tarefa com `tasks.suggestion_key` (índice único enquanto pendente): não duplica e some da lista até a tarefa ser concluída/cancelada. Vencimento pela prioridade (alta: amanhã; média: 2 dias; baixa: 3). As tarefas são criadas a partir do cálculo do banco, nunca de dados do navegador.

**D-053 · 2026-12-18 · implementada** — Relatórios em uma função (`report_overview(p_from)`, security invoker): funil (empresas cadastradas no período → analisadas → quentes → abordadas → responderam → reunião → proposta → fechadas, usando etapas alcançadas pelo histórico), vendas (fechadas no período: receita, taxa de ganho, ticket, ciclo, motivos de perda, por responsável), propostas, pipeline aberto, custo de IA (período, por tarefa, 6 meses) e campanhas. Cálculos conferidos com dados controlados (`tests/db/reports_check.sql`).

## Bot WhatsApp (fase nova)
**D-054 · 2026-12-18 · decisão do usuário** — Número novo dedicado (nova inbox Orkesio/UazAPI), Gemini plano gratuito (`gemini-3.5-flash-lite`, custo registrado zero e fora do orçamento da Anthropic; o Google pode usar as conversas), primeiro contato automático para nota ≥ 45, aviso de transferência por WhatsApp pessoal + tarefa urgente. Desenho em `docs/BOT_WHATSAPP.md`.

**D-055 · 2026-12-18 · implementada** — Lógica do bot no CRM (`src/lib/bot/`): entrada grava sem IA e valida o token da instância; resposta ~8 s depois junta mensagens seguidas e reserva o lote (sem resposta duplicada); "SAIR" marca "não contatar"; falha da IA → conversa vai para humano com tarefa e aviso. Primeiro contato: janela seg–sex 9–12/13–18, 1 por vez a cada 4–12 min (reserva atômica), aquecimento 10→20→limite, freio por 3 falhas seguidas ou 3 saídas no dia (pausa + aviso), só celular, nunca abordado.

**D-056 · 2026-12-18 · implementada** — Aprovação automática: mensagens do bot ficam com `auto_approved = true` e `approved_by` = administrador que ligou os envios automáticos (responsável pela regra). A trava do banco continua valendo (não contatar, envio só aprovado, enviada imutável).

**D-057 · 2026-12-18 · implementada** — Contrato de IA ampliado: tarefa `bot_reply`, anexos (áudio/imagem em base64) e provedor Gemini (fetch, JSON). Gemini gratuito não passa pelo orçamento (o limite do Google é por requisições).

**D-058 · 2026-12-19 · implementada (após teste do usuário)** — Vínculo conversa ↔ empresa conservador (`resolveCompany`): o número do dono nunca é vinculado; número já abordado pelo bot → empresa abordada; senão só se UMA empresa ativa tiver o número (com ou sem o 9); em qualquer outro caso fica sem vínculo. Pipeline, interação e "não contatar" só mudam para leads que o bot abordou — cliente que apenas escreve nunca tem a oportunidade alterada. O envio automático nunca repete um telefone que já tem conversa ou já foi abordado (mesmo em outra empresa) nem o do dono.

## Etapa 12 — Auditoria final
**D-059 · 2026-12-19 · implementada (autorizada)** — Backup diário por `pg_dump` (Docker postgres:17) no VPS às 3h, 14 cópias, URL do banco só no `deploy/.env` e passada por variável de ambiente; logs do container limitados (3 × 10 MB); `anon` sem EXECUTE em funções. Roteiros SQL antigos atualizados às regras D-035/D-042 (usuário grava logs/auditorias só em nome próprio).

**D-060 · 2026-12-19 · implementada** — Cópia externa do backup no Google Drive a cada 14 dias via rclone (Docker) no próprio VPS, escopo `drive.file`, retenção 120 dias. Descartado n8n: o container do n8n não enxerga a pasta de backups e a credencial Google existente é só do Sheets.

**D-061 · 2026-12-19 · implementada** — Avisos do bot para vários sócios: `bot_settings.notify_phones` (até 5). Todos recebem transferências/pausas, nunca são vinculados a empresas nem abordados (com e sem o 9). `owner_phone` fica como legado sincronizado (migration não destrutiva).

## Etapa 13 — Bot vendedor + Agenda
**D-062 · 2026-12-19 · implementada** — Agenda própria no CRM + Google Agenda via REST (sem SDK). Horários livres calculados por código (regras semanais, bloqueios, reuniões e freeBusy do Google). Sobreposição impedida no banco (exclusion constraint). Token do Google cifrado em `google_credentials` (só service_role); por isso as ações da agenda que criam/cancelam reuniões usam o cliente service_role **depois** de `getActionUser()` — exceção documentada à regra "service_role só na API interna". Reuniões online (Meet), 30 min, sem convidados (link vai pelo WhatsApp).

**D-063 · 2026-12-19 · implementada** — `anon`/`authenticated` sem TRUNCATE/TRIGGER/REFERENCES em todas as tabelas (TRUNCATE ignora RLS) e padrão ajustado para tabelas futuras.

**D-064 · 2026-12-19 · implementada** — Bot vendedor: a IA decide a *intenção* (`action`), o código decide o resto. Datas/horários nunca são escritos pela IA (o sistema calcula, filtra pela preferência e numera até 3 opções); a marcação revalida e grava; o limite de 2 objeções é imposto pelo código. "Não tenho interesse"/"não quero" deixam de ser saída automática e viram objeção; pedidos explícitos de parar continuam encerrando na hora (LGPD). Humano só se recusar a reunião, pedir pessoa, reclamar, remarcar/cancelar, ou falha de agenda/IA.

**D-065 · 2026-12-19 · implementada** — Retomada de contato: cadência conservadora para não parecer spam nem arriscar bloqueio do número não oficial — quem conversou recebe 2 retomadas (24 h e +72 h), quem nunca respondeu recebe 1 (72 h); encerra 96 h após a última. Regras em código (`followupPlan`), texto pela IA com fallback fixo, uma mensagem por execução, só em horário comercial de dias úteis.

**D-066 · 2026-12-19 · implementada** — Ligações no número do bot: sem atender/recusar pela API (a UazAPI documenta o evento `call`, não um endpoint de recusa); resposta por mensagem na 1ª, e na insistência (2ª em 48 h ou novo pedido por texto) aviso aos sócios para ligarem + tarefa urgente. Detecção e contagem em código; só o pedido por texto passa pela IA.

**D-067 · 2026-12-19 · implementada** — Para o cliente, o bot nunca cita nome de sócio: fala sempre "nossa equipe" (ligação, transferência, reunião, retomada e primeira mensagem), porque quem atende pode ser o Fernando ou o Bertrand.

**D-068 · 2026-12-19 · implementada** — Lembrete de reunião por mensagem fixa (sem IA), 2 h antes, uma vez, com janela diária 6h–22h (cobre reuniões às 8h e datas especiais no fim de semana). Após uma reunião marcada, a conversa sai da retomada automática.

**D-069 · 2026-12-19 · implementada** — Bot consultivo: site enviado pelo cliente é avaliado por código (reuso do leitor do Auditor, com proteção SSRF) e só os fatos verificados vão para a IA, que aponta 1–2 melhorias; avaliação cacheada na conversa. Diferenciais da Vexa ficam em `bot_settings.differentials`, editáveis no CRM (texto inicial é rascunho para o usuário revisar — o bot repete aos clientes).

**D-070 · 2026-12-19 · implementada** — Agendamentos do n8n sem restrição de horário/dia (WF05 a cada 5 min, WF07 a cada 15/5 min): o fuso do n8n não é garantido, então a janela (dias úteis 9h–12h/13h–18h de Brasília) é aplicada só pelo CRM, que já fazia isso.

**D-071 · 2026-12-20 · implementada** — Revisão de segurança (autorizada): proteção contra vazamento em duas camadas (prompt + filtro em código), teto de 20 respostas/h por conversa, aviso aos sócios quando o cliente escreve em conversa humana (1/30 min), painel com reuniões e conversas aguardando. Tema escuro como padrão (claro opcional, guardado no navegador). Não aplicados (usuário não escolheu): backup criptografado, IP fixo na leitura de sites, nova tentativa do Auditor, Auditor no Gemini. Proteção de senhas vazadas do Supabase exige plano pago.

**D-072 · 2026-12-20 · implementada** — Faixas de preço por serviço no catálogo (sugestão do documento "Vexa Flows — concorrentes e tabela de valores", a validar pelos sócios). O bot só cita faixa após N pedidos de valor (padrão 3, contado em código); antes disso valores em reais são bloqueados na saída.

**D-073 · 2026-12-20 · implementada** — Arquivos: bucket privado `vpa-files` (20 MB, só tipos de documento/imagem, MIME definido pela extensão) sem políticas para usuários; envio direto do navegador por link assinado de uso único emitido pelo servidor, registro invisível até o servidor confirmar que o arquivo chegou; download por link de 60 s; exclusão por quem enviou ou admin. Os arquivos NÃO entram no backup diário (pg_dump cobre só o banco).
**D-074 · 2026-12-20 · implementada** — Reunião do bot apresentada como "diagnóstico 100% gratuito" em convite, horários, confirmação, título do evento e lembrete.

**D-075 · 2026-12-20 · implementada** — Auditor falhava em ~55% (44 de 80 em 3 h, US$ 0,069 desperdiçados): 39 respostas cortadas no limite de 1.800 tokens. Correção: limite de 3.000, pedido de concisão, campos decisivos primeiro no schema, textos/listas longos cortados em vez de invalidar, listas finais opcionais, menos texto do site na entrada (3.000/1.500 caracteres). Esquema da ferramenta passa a ser gerado no modo "entrada" do zod (aceita transformações).

## Pendentes
_(nenhuma)_

**D-076 · 2026-12-20 · implementada** — Revisão de segurança. Maior risco encontrado: o bot avalia sites enviados por clientes no WhatsApp; a checagem de IP acontecia antes da conexão (DNS rebinding permitiria alcançar serviços internos do VPS). Leitura de sites passou para `node:http/https` com `lookup` próprio que valida o IP no momento da conexão, portas 80/443, sem credenciais na URL, redirecionamentos revalidados a cada salto e limite de descompressão. Também: comparação em tempo constante do token da UazAPI, mídia baixada com limite em streaming, CSP só em produção (scripts inline mantidos por exigência do Next; bloqueia iframes, plugins, `<base>`, formulários e conexões externas exceto Supabase) e GRANT por coluna em `conversations` (status, handoff_reason) e `meetings` (status). Mantidos por decisão: proteção de senhas vazadas (plano pago) e `google_credentials` sem política (só service role).

**D-077 · 2026-12-21 · implementada** — Pedido do usuário: feriados nacionais sem envio e intervalo de 10–20 min entre primeiros contatos. Calendário calculado no código (Páscoa por Meeus/Jones/Butcher), sem tabela no banco. Além dos feriados nacionais, ficam sem envio: Dia do Evangélico (30/11, DF), Carnaval (seg/ter), Corpus Christi e vésperas de Natal e Ano-Novo (pouca resposta). Vale para primeiro contato e retomadas; respostas do bot e lembretes de reunião continuam normais. Com 10–20 min, o máximo prático é ~30 envios/dia, abaixo do limite configurado de 40.

**D-078 · 2026-12-21 · implementada** — Pedido do usuário: não dar margem para o cliente encerrar ("se não fizer sentido, é só me avisar"). SDR (1ª mensagem) passa a terminar com pergunta aberta sobre a rotina/dor; bot e retomadas proibidos de oferecer saída; filtro em código (`stripExitPhrases`) remove essas frases antes de enviar (1ª mensagem, respostas, retomadas) e o texto registrado é o enviado. Opt-out explícito do cliente ("sair", "pare", etc.) continua respeitado. Calendário de feriados movido para `src/lib/calendar/holidays.ts` (usado pelo bot e, a seguir, pela agenda).

**D-079 · 2026-12-21 · implementada** — Playbook de vendas no prompt do bot (SPIN/Gap, empatia tática, Challenger, JOLT; fontes em `docs/BOT_WHATSAPP.md`) e roteiro da objeção de momento pedido pelo usuário ("começar na frente dos concorrentes"). Nova ação `later` + colunas `conversations.resume_at/resume_note` (migration `bot_resume`): a data é calculada em código (época → primeiro dia útil sem feriado, 9h30), não pela IA; até a data o bot não manda retomadas (evita ser chato); na data, a rotina retoma sozinha. Retomadas vencidas são lidas numa consulta própria, para não disputar a fila de 100 conversas das retomadas normais. Agenda: feriados/vésperas fora dos horários (data com horário especial vale mais); busca a partir da época pedida; marcação revalida além do limite de dias (antes, um horário além de 14 dias seria recusado como "ocupado"). Dado de mercado permitido: Sebrae 2026 (52% usaram IA em 2 semanas; 60% pretendiam adotar/ampliar) — verificado na Agência Sebrae (17/08/2026).

**D-080 · 2026-12-21 · implementada** — Feedback do usuário na conversa real com a OdontoMaxx: o bot mandou a lista de horários logo após "qual o custo?", contou "não quero reunião" como objeção (2 de 2 — mais uma e a conversa seria encerrada) e reofereceu horários depois da recusa. Mudanças: (1) horários só com aceite explícito do cliente (`client_accepted_meeting`), garantido em código; (2) recusa da reunião (`meeting_refused`) não conta como objeção e muda o bot para descoberta por mensagem; (3) pergunta de preço vira "depende do tamanho da operação" + pergunta de descoberta (faixa continua só a partir do 3º pedido); (4) "recusou a reunião" deixou de ser motivo de handoff — só proposta por escrito ou pedido de pessoa.

**D-081 · 2026-12-21 · implementada** — Pedido do usuário: o padrão é conversar e entender o negócio do cliente antes da reunião. Descoberta estruturada (migration `bot_discovery`: `conversations.discovery` jsonb, só objeto, ≤ 4 KB, escrita só pelo servidor): a IA devolve o que já se sabe e o código soma ao que estava (nunca apaga com vazio/"não sei"). Completa = atendimento + volume + dor + impacto (ferramentas opcional). Exceção: cliente pede a reunião → oferece na hora. A descoberta vai para notas da reunião/Google, aviso de reunião, aviso de transferência e tela da conversa — a equipe chega à reunião sabendo o contexto.

**D-082 · 2026-12-21 · implementada** — Pedido do usuário: quando a equipe responde pelo número do bot, o bot pausa por um período e volta sozinho se a equipe ficar esse período sem mandar mensagem; a mensagem fica registrada na conversa. Migration `bot_team_pause` (`conversations.bot_paused_until`, `bot_settings.human_pause_hours` padrão 2 h, GRANT UPDATE da coluna para "Assumir/Devolver/Encerrar"). Detecção pelo webhook (fromMe sem wasSentByApi, conferido no payload real); áudio da equipe transcrito pelo Gemini. Resposta pelo CRM usa a mesma pausa com prazo; "Assumir" segue sem prazo (motivo `MANUAL_HOLD_REASON`). Ao voltar (prazo vencido ou "Devolver ao bot"), o bot responde mensagens do cliente que ficaram sem resposta (comparação pelo relógio do banco). Conversa começada pela equipe num número novo não é assumida pelo bot.

**D-083 · 2026-12-21 · implementada** — Feedback do usuário (OdontoZ: "no momento não temos interesse" → o bot perguntou do volume de mensagens): com resposta fria não se faz descoberta; o bot desarma (sem pressão, "accusation audit" de Chris Voss) e propõe o diagnóstico gratuito com pergunta orientada ao "não". Retomadas de quem não deu continuidade passam a convidar para o diagnóstico. A descoberta primeiro (D-081) fica para quando o cliente está aberto.

**D-084 · 2026-12-21 · implementada** — Pedido do usuário: o bot deixa de se apresentar como assistente de IA e passa a dizer que faz parte da equipe da Vexa Flows (SDR em modo bot, prompt da conversa, retomadas). Limite mantido por honestidade com quem conversa e por risco jurídico/reputacional: nunca afirmar ser humano nem inventar nome; pergunta direta ("é robô?") → resposta sincera. Contexto: o PL 2.338/2023 (Marco Legal da IA, com regras de transparência) teve urgência aprovada na Câmara em 16/12/2026 e ainda não é lei.
Complemento (mesmo dia): revelação de que é IA só quando oportuno, como demonstração do produto ("agente de inteligência artificial autônomo, construído pela equipe da Vexa Flows"), no máximo 1 vez; pergunta direta continua com resposta sincera.

**D-085 · 2026-12-21 · implementada** — Pedido do usuário: botão para enviar pelo CRM a abordagem já aprovada. Envio humano (aprovação + clique), pelo número do bot, com o mesmo registro do envio automático (conversa com o bot, histórico, oportunidade). Migration `outreach_sent_via` (bot/crm/manual, com backfill): envios automáticos e pelo CRM somam no mesmo limite diário do aquecimento, porque saem do mesmo número. Limite e horário comercial são avisos com confirmação (decisão humana); espaçamento de 1 min e demais bloqueios não têm atalho.


**D-086 · 2026-12-21 · implementada** — Usuário: site custa ~R$ 700–1.000; a tabela sugerida (R$ 3.500–9.000) estava fora do mercado dele. Atualizado no catálogo e retirada a média geral do texto de faixas. Na conversa com a FRS Advocacia o bot citou a faixa de "Sistemas de agendamento" (R$ 6–18 mil), também da tabela sugerida — demais faixas aguardam revisão do usuário.

**D-087 · 2026-12-21 · implementada** — Feedback do usuário (FRS Advocacia): o bot respondia perguntas do cliente com outras perguntas (volume) e ignorou 3 pedidos de apresentação. Regra de diálogo no topo das regras de escrita; dado desconhecido vira "cliente não soube informar" (não é perguntado de novo); pedido de apresentação/proposta é respondido na conversa e transferido à equipe para o material escrito.

## D-088 — Números que o bot não responde (21/12/2026)
- Os WhatsApps dos sócios (`notify_phones`/`owner_phone`) passam a ser ignorados pelo bot: mensagens e ligações deles não geram resposta nem conversa (antes o bot respondia, como "teste pelo próprio celular").
- Nova lista configurável `bot_settings.ignore_phones` (até 20) na tela Bot WhatsApp → "Números que o bot não responde". Comparação com e sem o 9.
- Pedido: parar de responder 3 números (2 sócios + 1 na lista). Os números reais ficam só no banco, não no repositório. Conversas abertas com esses números foram encerradas na migration.

## D-089 — Repositório sem dados pessoais e com autoria do Fernando (21/12/2026)
- Histórico reescrito (git filter-repo): autor/committer de todos os commits = fernando; telefones reais substituídos por fictícios (5561999990001/2, 5561988880003) em todos os commits.
- Regra: nunca gravar telefones, e-mails ou dados de clientes reais em código, testes, migrations ou docs. Dados reais só no banco.

## D-090 — Demo de site na reunião (22/12/2026)
- Quando o produto que faz sentido é site (cliente sem site, site fraco ou interesse em site), o bot usa como atrativo do convite: "na reunião a gente já te mostra uma demo de como o site de vocês ficaria". No máximo 1 vez por conversa; não promete demo para outros produtos.

## D-091 — Abordagem pelo produto certo, com IA gratuita (22/12/2026)
- Análise com IA, nota do lead e abordagem do SDR passam a usar o Gemini (plano gratuito) quando há `GEMINI_API_KEY`, como o bot. Para voltar uma tarefa ao Claude: `AI_PROVIDER_<TAREFA>=anthropic`. Sem chave do Gemini, nada muda.
- A análise (site + dados da empresa) já escolhe o serviço recomendado e as oportunidades; agora a abordagem e o bot giram em torno desse serviço, não mais sempre em "mensagens fora do horário":
  - SDR: liga 1 fato observado ao ganho do serviço recomendado; pergunta final ligada a esse serviço (exemplos por serviço).
  - Bot: recebe oportunidades e até 4 fatos observados da análise; regra "FOCO NO PRODUTO CERTO"; campos da descoberta com rótulos neutros ("Como funciona hoje", volume genérico); textos de reserva sem citar atendimento.
- Atenção: no plano gratuito do Gemini, o Google pode usar os dados enviados para melhorar os produtos dele; vão só dados públicos da empresa e a conversa (como já ocorria no bot). Limite de requisições por minuto do plano gratuito: lotes grandes de análise podem precisar de nova tentativa.

## D-092 — Análise volta para o Claude Haiku (22/12/2026)
- A pedido do usuário, análise com IA, nota do lead e abordagem do SDR voltam ao Claude Haiku (modelo econômico, padrão D-036). O bot continua no Gemini.
- Mantido do D-091: abordagem e bot focados no serviço recomendado pela análise.

## D-093 — Nota do site e abordagem "site deixando a desejar" (22/12/2026)
- Nota técnica do site (0–100) calculada em código (`src/lib/auditor/site-quality.ts`), sem IA. Critérios: celular 20 · velocidade 15 (≤2,5 s 15; ≤4 s 8) · botão de WhatsApp 15 · HTTPS 10 · descrição para o Google 10 · título 5 · H1 5 · formulário/agendamento/chat 10 · medição de visitas 5 · imagens com descrição 5; −10 se o rodapé mostra © de 2 anos atrás ou mais. Site fora do ar = 0; sem site próprio = sem nota.
- Abaixo de 60 = "deixando a desejar". Gravada em `audits.site_score` e `audits.site_issues` a cada análise e mostrada no card da análise.
- Abordagem (SDR) e bot: se deixando a desejar → elogio real à empresa + 2–3 pontos da lista + convite para reunião com demo de como o site ficaria; se 60 ou mais → não criticar o site.
- A análise da IA recebe a nota e inclui o serviço de Site nas oportunidades quando o site está fraco.

## D-094 — Negativa definitiva: despedida "à disposição" e 1 contato leve em 3 semanas (22/12/2026)
- Quando a negativa não dá mais para contornar (2ª recusa após o desarme, recusa firme/institucional, limite de objeções), o bot responde: agradece, diz que não é para empurrar nada e que fica à disposição; sem pergunta e sem dizer que vai voltar a chamar.
- A conversa não é encerrada de vez: fica com o bot, sem as retomadas normais (24 h/72 h), com 1 contato leve agendado para 21 dias depois (próximo dia útil, 09:30), por `resume_at` + `resume_note` iniciando com "Sem interesse no momento".
- O contato leve tem prompt próprio: sem "como combinamos", sem cobrar a recusa, 1 ideia útil + "sigo à disposição". Sem resposta, encerra após 96 h. Se o cliente voltar a falar antes, o contato agendado cai.
- Não vale para pedido de parar (opt-out), `do_not_contact` nem despedida após reunião marcada (essas encerram).

## D-095 — Abertura "dar antes de pedir" e resposta automática (22/12/2026)
- Primeira mensagem (SDR): saudação curta sem descrever a Vexa → achado específico da empresa → consequência em 1 frase → pedido de interesse que oferece algo ("Quer que eu te mande o que encontrei?"). Sem pergunta de descoberta e sem "isso ou aquilo" (ex.: "Google ou indicação?") na abertura. Site fraco: elogio + 2–3 pontos + oferta de mostrar a demo.
- Bot: regra DAR ANTES DE PEDIR (algo útil antes de cada pergunta; nada de pergunta que encerra o assunto); quando o cliente aceita "pode mandar", entrega na hora 2–3 pontos da análise e convida; contorno do "é tudo por indicação" (quem recebe indicação pesquisa o nome antes de chamar).
- Resposta automática da empresa (saudação, menu, aviso de horário) detectada em código (`isAutoReply`): o bot responde 1 vez com mensagem que se explica sozinha (motivo + achado + pedido para encaminhar + convite leve) e não repete a pergunta anterior; automáticas seguintes não geram resposta.

## D-096 — Número sem WhatsApp não pausa o bot nem é tentado de novo (22/12/2026)
- Causa real do aviso de 22/12 11:00: o lead "Lírio Odontologia" tinha número sem WhatsApp; a abordagem foi rejeitada, mas o lead continuava elegível e o bot tentou o mesmo número 3 vezes (gerando um rascunho novo a cada vez), o que acionou o freio de "3 falhas seguidas". A conexão estava normal.
- Agora: erro "not on WhatsApp" grava "Número sem WhatsApp (verificado no envio)", registra nota na empresa, libera o próximo lead na rodada seguinte e não conta para o freio. Empresas com abordagem de WhatsApp rejeitada por número sem WhatsApp (pelo envio ou pelo botão do CRM) deixam de ser escolhidas. Falhas antigas com essa mensagem também são reconhecidas.

## D-097 — Pivô para site com SEO + GEO e freio de interrogatório (23/12/2026)
- Caso PróRir (Asa Sul): o bot fez 5 perguntas seguidas sobre atendimento; a clínica disse que é tranquilo e que já usa planilhas ("Já temos. Obrigado") e o bot tratou como negativa definitiva.
- Pivô: quando o cliente mostra que agente de IA/CRM/automação não faz sentido, o bot para de perguntar sobre isso e, 1 vez, puxa para site (reformulação/site novo) com SEO + GEO, usando os fatos reais do site; unidade de franquia → página própria da unidade alinhada à marca. "Já temos/aqui é tranquilo" só vira negativa definitiva se recusar também o pivô.
- Freio de interrogatório: `questionStreak` conta respostas seguidas do bot terminadas em pergunta; a partir de 2, o prompt proíbe nova pergunta de descoberta e manda entregar algo ou pivotar.
- Catálogo: descrição do serviço de Site destaca SEO + GEO (migration `site_seo_geo`).

## D-098 — Venda de solução, não de produto (23/12/2026)
- A Vexa vende soluções sob medida para a dor do cliente; o catálogo é referência e pode ser combinado. O bot segue: hipóteses de dor (análise + segmento) → confirma 1 dor por vez → propõe a solução em 1–2 frases pelo resultado no dia a dia → convida para a reunião de 30 min para desenhar/mostrar a solução.
- Dor negada → troca de hipótese usando o que o cliente contou (ex.: atendimento tranquilo + planilhas → automação/painel), até 2 trocas; depois, convite para o diagnóstico gratuito. Site com SEO + GEO vira uma das hipóteses (não o padrão).
- Descoberta: novo campo `solucao` ("Solução proposta"), que vai para as notas da reunião, evento do Google, avisos e tela. "Pronto para convidar" passa a ser dor confirmada + solução proposta (antes: atendimento, volume, dor e impacto).
- Substitui "DESCOBERTA PRIMEIRO" (D-081), "FOCO NO PRODUTO CERTO" (D-091) e o "PIVÔ PARA SITE" (D-097).

## D-099 — Retomadas em dias úteis e cota extra do dia (23/12/2026)
- Retomada no dia seguinte era cedo demais. Pesquisas de prospecção (Instantly/Belkins, lemlist, MailReach) apontam ~3 dias antes da 1ª retomada e espaçamento crescente; no WhatsApp, que é mais pessoal, usamos o lado conservador.
- Novo ritmo (dias úteis, mesma hora, sem fim de semana e sem feriados/dias sem envio): quem nunca respondeu → 3 e +5 dias úteis (2 retomadas); quem respondeu e sumiu → 2 e +4; sem resposta, encerra 5 dias úteis após a última. `addBusinessDays` em `rules.ts`.
- Cota extra só hoje: `bot_settings.extra_quota` (0–30) + `extra_quota_on`; soma ao limite do aquecimento/configurado só no dia marcado (envio automático e aviso do envio pelo CRM). Formulário "Cota extra só hoje" no card Situação (admin), com alerta de risco de bloqueio.

## D-100 — Novo contato 1 mês depois do encerramento por silêncio (23/12/2026)
- Quando o cliente não responde às retomadas, a conversa não é encerrada de vez: fica com o bot com `resume_at` = 30 dias depois (próximo dia útil, 09:30) e `resume_note` "Sem resposta às retomadas", com nota na empresa.
- Na data, mensagem leve com prompt próprio (não cobra resposta, 1 ideia útil + convite para o diagnóstico). Depois dela, sem retomadas normais; sem resposta, encerra de vez 5 dias úteis depois (não agenda outro mês).
- Não vale para quem disse "não" (D-094, já tem o contato de 3 semanas), para conversas com reunião marcada (acompanhamento da equipe), opt-out e "não contatar". Se o cliente escrever antes, o contato agendado cai e o ciclo recomeça.

## D-101 — Assistente do CRM com Gemini gratuito (23/12/2026)
- Página "Assistente" (/assistente, menu Visão geral) com chat para dúvidas de uso e perguntas sobre os dados. Tarefa de IA `assistant`, Gemini (plano gratuito) por padrão; `AI_PROVIDER_ASSISTANT` troca.
- Fluxo em 2 chamadas: (1) planejador escolhe até 3 consultas de uma lista fixa; (2) resposta com os dados buscados pelo código. Sem SQL gerado por IA.
- Consultas só de leitura, com a sessão do usuário (RLS): resumo_geral, buscar_empresas, detalhe_empresa, pipeline, conversas_bot, reunioes, abordagens (com taxa de resposta), tarefas, campanhas, servicos, uso_ia. Filtros por texto feitos no código.
- Privacidade: não envia telefones nem e-mails ao Gemini; envia nomes de empresas, resumos e números. No plano gratuito o Google pode usar os dados enviados (aviso na tela). Conteúdo dos dados é tratado como informação, nunca instrução.
- Links da resposta só para páginas internas do CRM (`SAFE_LINK`). Conversa só na tela (não é salva). Pergunta até 1.000 caracteres; últimas 6 trocas como contexto.

## D-102 — Enter no celular e "o bot envia amanhã?" no assistente (23/12/2026)
- Enter envia só com teclado físico; em tela de toque (`pointer: coarse`) Enter quebra linha e o envio é pelo botão; nunca durante composição/autocorretor (`isComposing`, keyCode 229). Vale para o Assistente e para a resposta manual ao cliente no Bot (`enterSubmits` em `utils.ts`). Causa: o retorno do teclado do iPhone enviava a pergunta pela metade.
- Assistente: nova consulta `status_bot` (ligado/pausado, cota de hoje, se envia em cada um dos próximos dias com o motivo — fim de semana ou nome do feriado —, próximo envio possível, retomadas/contatos/reuniões previstos por dia). Guia do CRM explica que o bot responde a qualquer hora e só os envios automáticos seguem a janela. `noSendLabel` dá o nome do feriado.

## D-103 — Seleção do próximo lead percorre todos os candidatos (23/12/2026)
- Causa real de "aumentei a cota para 15 e ele parou em 13" (23/12): o bot só olhava os 50 leads de maior nota; os elegíveis desses já tinham sido abordados (o restante era fixo ou sem WhatsApp), então cada rodada dava "nenhum lead elegível" — havia 14 elegíveis abaixo da 50ª posição.
- Agora `nextLead` percorre os candidatos em páginas de 100 (até 2.000), na mesma ordem (nota, data da nota, id), com as mesmas exclusões.
- Corrigido também o assistente: a consulta `status_bot` lia a coluna `enabled` (não existe; é `replies_enabled`).

## D-104 — Tela "This page couldn't load" no assistente e versões antigas abertas (25/12/2026)
- Sintoma: ao enviar a pergunta, a tela inteira trocava pelo erro padrão do Next. Os registros de IA mostram as duas chamadas ao Gemini concluídas, e o erro era do navegador (sem código de servidor). Causa mais provável: aba aberta antes de uma atualização do CRM (versão antiga no navegador recebendo resposta da versão nova).
- Correções: (1) o assistente trata falha no envio dentro do chat ("recarregue a página") sem derrubar a tela; (2) `src/app/(app)/error.tsx`: erro em português com o detalhe, "Tentar de novo" e "Recarregar", e recarrega sozinho 1 vez quando o erro é de versão antiga (chunk/Server Action); (3) `deploymentId` = commit (`NEXT_DEPLOYMENT_ID` em `atualizar.sh` → `docker-compose.yml` → `Dockerfile`): o Next detecta aba de versão anterior e faz recarga completa em vez de quebrar.
- Impacto na infraestrutura: só um argumento de build novo; nada muda em portas, domínio, banco ou n8n. Se o argumento faltar, o valor é "local".
- **Causa confirmada (25/12, 23:50):** reproduzido em build de produção + Chrome headless. O efeito de rolagem do chat era `useEffect(() => el.scrollIntoView(...))`; no Chrome atual `scrollIntoView` devolve uma Promise e o React a tratou como função de limpeza → "h is not a function" ao receber a resposta (no iPhone/Safari funcionava). Corrigido com corpo em bloco; nenhum outro efeito do projeto devolve expressão.
