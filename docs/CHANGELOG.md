# CHANGELOG

## 25/12/2026 — Assistente sem tela de erro e proteção contra versão antiga aberta (D-104)
- `chat.tsx` (try/catch), `src/app/(app)/error.tsx`, `deploy/atualizar.sh`, `deploy/docker-compose.yml`, `Dockerfile` (`NEXT_DEPLOYMENT_ID`).

## 23/12/2026 — Bot não parava mais por falta de leads no top 50 (D-103)
- `engine.ts` (`nextLead` paginado), `assistant/tools.ts` (coluna `replies_enabled`), fake do Supabase com `range`.

## 23/12/2026 — Enter no celular e status do bot no assistente (D-102)
- `utils.ts` (`enterSubmits`), `chat.tsx`, `manual-reply.tsx`, `holidays.ts` (`noSendLabel`), `assistant/tools.ts` (`status_bot`), `assistant/rules.ts`.

## 23/12/2026 — Assistente do CRM (D-101)
- Novos: `src/lib/assistant/` (rules, tools, service, actions), `src/components/assistant/chat.tsx`, página `/assistente`, item no menu; tarefa de IA `assistant` (Gemini).

## 23/12/2026 — Novo contato 1 mês depois do silêncio (D-100)
- `rules.ts` (`NO_REPLY_NOTE`, `noReplyResumeAt`, `isDormantNote`, prompt de reaproximação), `engine.ts` (encerramento vira agendamento na 1ª vez).

## 23/12/2026 — Retomadas em dias úteis e cota extra do dia (D-099)
- `rules.ts` (`FOLLOWUP_DELAYS` em dias úteis, `addBusinessDays`, `limitToday`), `engine.ts`, `queries.ts`, `actions.ts` (`setExtraQuotaAction`), `settings-form.tsx` (`ExtraQuotaForm`), página Bot; migration `bot_extra_quota`.

## 23/12/2026 — Bot vende solução, não produto (D-098)
- `rules.ts`: caminho hipótese → confirma → propõe → convida; troca de hipótese; campo `solucao` na descoberta; catálogo como referência.

## 23/12/2026 — Pivô para site com SEO + GEO e freio de interrogatório (D-097)
- `rules.ts` (`questionStreak`, regras do pivô e da negativa), `engine.ts` (contagem no prompt), migration `site_seo_geo`.

## 22/12/2026 — Número sem WhatsApp não pausa os envios (D-096)
- `rules.ts` (`isNotOnWhatsApp`, `isNoWhatsAppRejection`), `engine.ts` (seleção do lead, freio, tratamento do erro), `sdr/actions.ts` (rótulo compartilhado).

## 22/12/2026 — Abertura "dar antes de pedir" e resposta automática (D-095)
- `sdr.ts` (estrutura da 1ª mensagem), `rules.ts` (`isAutoReply`, regras do bot, contorno da indicação), `engine.ts` (resposta automática 1 vez).

## 22/12/2026 — Negativa definitiva com contato leve em 3 semanas (D-094)
- `rules.ts` (regra "Negativa definitiva", prompt de reaproximação, `noInterestResumeAt`), `engine.ts` (`parkNoInterest`, retomada sem follow-ups normais).

## 22/12/2026 — Nota do site e abordagem para site fraco (D-093)
- Migration `audit_site_score`; `site-quality.ts`; sinal `copyrightYear`; nota no card da análise, no SDR e no bot.

## 22/12/2026 — Análise, nota e abordagem de volta ao Claude Haiku (D-092)
- `core.ts`: só o bot usa Gemini por padrão.

## 22/12/2026 — Abordagem pelo produto certo + Gemini gratuito na análise/SDR (D-091)
- `core.ts` (roteamento), `sdr.ts` (regras da abordagem), `rules.ts` (foco no produto, descoberta neutra, `analysisExtras`), `engine.ts` (contexto da análise para o bot).

## 22/12/2026 — Bot oferece demo do site na reunião (D-090)
- Regra no prompt do bot quando o produto é site.

## 21/12/2026 — Bot ignora sócios e lista "não responder" (D-088)
- Migration `bot_ignore_phones`; engine ignora mensagens/ligações desses números; campo na configuração do bot.

## 2026-12-18 — Etapa 5 (pipeline, tarefas, propostas)
- `/pipeline` (Kanban), `/pipeline/[id]`, `/tarefas`, `/tarefas/[id]`, `/propostas`, `/propostas/[id]`; seções na página da empresa.
- `src/lib/crm/pipeline*.ts`, `src/components/pipeline/*`; `tests/unit/pipeline.test.ts`, `tests/db/pipeline_check.sql`.

## 2026-12-16 — Deploy
- `Dockerfile`, `.dockerignore`, `deploy/` (compose com Traefik, `.env.example`, `diagnostico.sh`, `atualizar.sh`, README).

## 2026-12-16 — Hunter (Google Places)
- Migration `hunter`; `src/lib/hunter/*` (cliente Places, conversão, dedup, ações, consultas); telas `/campanhas`, `/campanhas/nova`, `/campanhas/[id]`.
- Empresa mostra origem "Google Maps (Hunter)" e link para o Google Maps. `.env.example`: `HUNTER_MONTHLY_REQUEST_LIMIT`.

## 2026-12-16 — Etapa 4 (empresas e contatos)
- Empresas: `/empresas` (busca, status, arquivadas, paginação), `/empresas/nova`, `/empresas/[id]` (dados, contatos, histórico), `/empresas/[id]/editar`, arquivar/restaurar, aviso de duplicata.
- Contatos: `/contatos` (busca, paginação), adicionar na empresa, `/contatos/[id]/editar`, arquivar/restaurar.
- `src/lib/crm/*` (validação, consultas, ações, linha do tempo); componentes de formulário, filtros e paginação; tipos do banco.

## 2026-12-16 — Etapa 3 (autenticação e dashboard)
- `src/proxy.ts` (sessão + proteção de rotas); `src/lib/auth/*` (DAL, ações, validação).
- Telas: `/login`, `/esqueci-senha`, `/auth/confirm`, `/definir-senha`, `/perfil`; menu do usuário com logout; `/auth/inativo`.
- Configurações e status das integrações só para admin.
- Dashboard: 6 indicadores reais via migration `dashboard_metrics`.
- Templates de e-mail em `supabase/templates/`; cabeçalhos de segurança; Vitest (25 testes).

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

### Ajuste Etapa 5 — botão "Nova oportunidade"
- `/pipeline/nova` com seletor de empresa; botão no cabeçalho do Pipeline, no estado vazio e na página da empresa (`?empresa=` pré-seleciona).
- Linha do tempo: etapas e status de tarefas/propostas em português; concordância de gênero ("Oportunidade adicionada").
- **Checkpoint 5 aprovado pelo usuário (2026-12-18).**

## Etapa 8 — Camada de IA (2026-12-18)
- Migration `ai_layer`: `ai_logs.created_by`, gravação pelo autor, RPC `ai_spend`.
- `src/lib/ai/`: contrato `AiProvider`, roteador `runAi` (orçamento, validação zod, log), provedor Claude (fetch, ferramenta forçada, nova tentativa), preços.
- Configurações → "Inteligência artificial": gasto do mês/dia, limites, testar conexão, últimas chamadas.
- Deploy: `ANTHROPIC_API_KEY`, `AI_MONTHLY_BUDGET_USD`, `AI_MODEL_*` no compose.
- Orçamento de IA: US$ 5/mês (~R$ 30), sem limite diário; Haiku como padrão em todas as tarefas (D-036).
- Etapa 8 testada em produção pelo usuário: chamada real ao Claude OK (US$ 0,000096).

## Etapa 9 — Auditor + Lead Scoring (2026-12-18)
- Migration `auditor`; leitura segura do site; prompt com fontes e catálogo por código; saneamento anti-invenção; reaproveitamento por hash.
- Empresa: cartão "Análise de IA e nota do lead" (resumo, serviços recomendados, fatos com fonte, hipóteses, cálculo da nota), selo de nota no topo.
- Lista de empresas: coluna Nota e ordenação "Maior nota". Histórico: "Análise de IA realizada" / "Nota do lead calculada".
- **Checkpoint 8 aprovado pelo usuário (2026-12-18).** Custo real da análise: US$ 0,0014.

## Etapa 10 — SDR (2026-12-18)
- Migration `sdr` (campos da abordagem + trava `outreach_lock` + histórico sem texto).
- Empresa: seção "Abordagem (SDR)" com gerar (canal sugerido), editar, aprovar/descartar, abrir no WhatsApp/e-mail, copiar, marcar como enviada.
- Nova página **Abordagens** (menu Prospecção): fila "Para aprovar", aprovadas, enviadas, descartadas.
- Pipeline avança sozinho: aprovada → "Abordagem preparada"; enviada → "Contato realizado" + interação registrada.
- SDR (ajuste após teste do usuário): mensagens mais curtas (WhatsApp ≤ 280 caracteres, e-mail ≤ 80 palavras, ligação ≤ 50 palavras; aviso acima de 400); aviso quando WhatsApp é escolhido para telefone fixo; botão "Número sem WhatsApp" (descarta com motivo).
- **Checkpoint 9 aprovado pelo usuário (2026-12-18).**

## Etapa 6 — Integração n8n (2026-12-18)
- API interna `/api/internal/v1` (segredo `x-vexa-key`, validação, idempotência, logs) com `campaign.start`, `audit.request`, `outreach.generate`, `execution.status`, `request.complete`.
- Hunter/Auditor/SDR extraídos para funções reutilizáveis (`run.ts`); cliente service role só no servidor.
- Página **Automações** (admin): configuração, teste CRM → n8n → CRM, últimas execuções.
- Migration `automation`. Workflows `VPA_WF00`, `VPA_WF02`, `VPA_WF04` criados inativos no n8n; exports em `n8n/`.
- **Checkpoint 6 aprovado pelo usuário (2026-12-18).**

## Etapa 11 — Follow-up e relatórios (2026-12-18)
- Migration `reports`: `tasks.suggestion_key`, `followup_suggestions()`, `report_overview()`, `deal_reached_stages()`.
- Página **Follow-up** (CRM): sugestões por prioridade com "Criar tarefa" / "Criar todas"; aviso no Dashboard.
- Página **Relatórios** (Visão geral): período, KPIs de vendas, funil com conversões, desempenho, motivos de perda, custo de IA (6 meses) e campanhas.
- Usuário autorizou seguir após a Etapa 11 (2026-12-18). Canal do bot confirmado: Orkesio (UazAPI, conta martzssolutionsshop; 1 de 2 inboxes em uso).

## Bot WhatsApp (2026-12-18)
- Migration `bot`; `src/lib/bot/` (regras, cliente UazAPI, motor de conversa e de primeiro contato); provedor Gemini; operações `whatsapp.inbound`, `whatsapp.process`, `whatsapp.outreach_tick`.
- Página **Bot WhatsApp** (configuração, situação, conversas) e **conversa** (histórico, assumir/devolver/encerrar).
- Workflows `VPA_WF05_Bot_Saida` e `VPA_WF06_Bot_Entrada` (inativos). Tudo começa desligado.

## Etapa 12 — Auditoria final (2026-12-19)
- Relatório `docs/AUDIT.md` com 8 pontos por prioridade; nenhuma correção aplicada sem autorização.
- Auditoria: correções 1 (backup diário), 4 (limite de logs) e 6 (anon sem EXECUTE) aplicadas com autorização.
- Backup: cópia automática para o Google Drive a cada 14 dias (rclone, escopo drive.file).
- Página pública `/privacidade` (exigida pelo Google para publicar o acesso de backup ao Drive).
- Bot: avisos para mais de um sócio (Fernando e Bertrand).
- Etapa 13.1/13.2: página Agenda (horários, bloqueios, regras, reuniões, marcação manual) e integração com Google Agenda + Meet. Privilégios de API endurecidos.
- Correção: página Agenda caía ao abrir (constante importada de componente cliente). Guarda automática contra esse tipo de erro.
- Correção: retorno da conexão do Google (e saída de usuário inativo) ia para o endereço interno do servidor.
- Agenda: vários intervalos por dia digitados livremente ("8-12, 15-19"), horário especial por data e bloqueio de algumas horas.
- Etapa 13.3: bot vendedor — contorna até 2 objeções, convida para reunião quando perguntam preço, oferece 3 horários livres (agenda + Google, respeitando a preferência do cliente) e marca sozinho com Google Meet.
- Bot: retomada automática quando o cliente para de responder (24 h e +72 h; 72 h para quem nunca respondeu) e encerramento sem resposta. Workflow n8n VPA_WF07_Bot_Rotinas.
- Bot: ligações recebidas — pede para escrever; se o cliente insistir, avisa os sócios para ligarem (WhatsApp + tarefa urgente).
- Bot: fala "nossa equipe" em vez do nome de um sócio.
- Etapa 13.4: lembrete pelo WhatsApp 2 h antes da reunião, com link do Meet (WF07).
- Correção: o bot responde já na 1ª ligação também quando o número é de um sócio (testes pelo próprio celular).
- Bot consultivo: pede e avalia o site do cliente (melhorias reais), roteiros para "já tenho" e diferenciais da Vexa editáveis no CRM.
- Bot: responder o cliente direto pela conversa no CRM (sem custo de IA), com atualização automática da conversa.
- n8n: agendamentos sem restrição de horário (a janela de Brasília fica no CRM); Etapa 13 aprovada.
- Tema escuro como padrão no CRM, com opção de tema claro no menu do usuário.
- Segurança do bot (anti-vazamento e anti-abuso), aviso quando o cliente escreve numa conversa com a equipe, painel com reuniões e conversas aguardando.
- Bot: faixa de preço só depois de o cliente insistir (3º pedido, configurável); faixas por serviço no catálogo. Documento de concorrentes e tabela de valores.
- Aba Arquivos (enviar, baixar, filtrar e excluir contratos e documentos; ligação com empresas). Reunião do bot como diagnóstico 100% gratuito. Correção do cabeçalho no tema escuro.
- Empresas: botão "Analisar com IA" para dar nota a todas as empresas sem nota, com progresso e opção de parar.
- Auditor: corrigidas as falhas por resposta cortada (desperdiçavam tokens); análises mais curtas e entrada menor.
- Segurança (revisão completa): leitura de sites com IP fixado na conexão (fecha DNS rebinding; sites enviados por clientes no WhatsApp não alcançam a rede interna do servidor), só portas 80/443, sem usuário:senha na URL, proteção contra bomba de compressão; mais faixas de IP internas bloqueadas; token da UazAPI comparado em tempo constante; download de mídia lido em partes com limite de 8 MB; Content-Security-Policy em produção; migration `column_update_grants` (usuários só alteram status/motivo em conversas e status em reuniões). D-076.
- Bot: envios automáticos (primeiro contato e retomadas) param em feriados nacionais, Dia do Evangélico (DF), Carnaval, Sexta-feira Santa, Corpus Christi e vésperas de Natal/Ano-Novo; intervalo entre primeiros contatos passa de 4–12 para 10–20 min. D-077.
- Bot/SDR: sem "porta de saída" nas mensagens ("se não fizer sentido, é só me avisar", "se não tiver interesse", "pode ignorar"); a 1ª mensagem termina com pergunta aberta sobre a rotina/dor da empresa. Filtro em código remove essas frases da 1ª mensagem, das respostas e das retomadas. Retomadas sem "vou parar de insistir". D-078.
- Bot: playbook de vendas consultivas no prompt (escuta, descoberta SPIN, empatia tática, recomendação única, sem pressão falsa) e roteiro "só ano que vem" (começar na frente → diagnóstico já reservado para a época → retomada combinada). Nova ação "later": o bot guarda a data, não insiste antes e retoma sozinho na data (dia útil, sem feriado). Agenda: sem feriados/vésperas, horários na época pedida ("janeiro", "depois do carnaval") e marcação além de 14 dias. Conversa mostra a retomada combinada. D-079.
- SDR: campos internos da 1ª mensagem (diagnóstico, próximo passo, perguntas) são cortados em vez de invalidar a resposta — uma falha real às 09:45 (próximo passo com mais de 300 caracteres) travava o lead e desperdiçava a chamada. A mensagem ao cliente continua estrita.
- Bot: depois de "não quero reunião", segue conversando para entender a necessidade (não conta como objeção, não reenvia horários); horários só quando o cliente aceita; pergunta de preço vira pergunta de descoberta, sem falar valor. D-080.
- Bot: descoberta primeiro como padrão — entende o negócio (atendimento, volume, dor, impacto) antes de convidar para o diagnóstico; o que o cliente contou fica salvo, aparece na conversa do CRM e vai para as notas da reunião, o evento do Google e os avisos. D-081.
- Empresas: quadro "Conversa no WhatsApp" na ficha da empresa (status, interesse, o que o cliente contou do negócio, resumo do bot, reunião marcada ou retomada combinada e botão "Abrir conversa"); some quando a empresa não tem conversa.
- Bot: quando a equipe responde pelo celular (no número do bot) ou pelo CRM, a mensagem fica registrada na conversa (áudio transcrito) e o bot pausa; se a equipe ficar 2 h sem responder (ajustável em Configuração, 1–72 h), o bot volta sozinho e responde quem estiver esperando. "Assumir" continua sem prazo; "Devolver ao bot" já responde o cliente que esperava. D-082.
- Bot: resposta fria ("no momento não temos interesse") → desarma e propõe o diagnóstico gratuito, sem pergunta de descoberta; retomadas de quem não deu continuidade convidam para o diagnóstico. D-083.
- Bot: apresenta-se como parte da equipe da Vexa Flows (sem anunciar que é IA); nunca afirma ser humano e, se perguntarem diretamente, responde com sinceridade. D-084.
- Abordagens: botão "Enviar pelo WhatsApp do bot" para mensagens aprovadas — envia direto do CRM, abre a conversa com o bot, registra histórico e oportunidade; avisa (com "Enviar mesmo assim") fora do horário ou acima do limite do aquecimento; 1 min entre envios. "Marcar como enviada" virou "Já enviei por fora" no WhatsApp. D-085.
- Preços: site passa a R$ 700–1.000 de implantação (migration `site_price`); removida a "média geral R$ 5–20 mil" que o bot citava junto das faixas. D-086.
- Bot: diálogo de verdade — responde primeiro o que o cliente perguntou, não devolve pergunta com pergunta, não repete pergunta já respondida ("cliente não soube informar" conta como resposta); pedido de apresentação → explica como funcionaria ali mesmo e a equipe envia o material por escrito (transferência). D-087.
- Bot WhatsApp: o contador "Hoje: X de Y" soma os envios automáticos e os feitos pelo CRM (mesmo limite do número), como o envio já fazia.
