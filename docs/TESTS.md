# TESTS — Vexa Prospect AI

| Data | Etapa | Teste | Resultado |
|---|---|---|---|
| 2026-12-16 | 0 — Documentação | Estrutura de pastas, docs e `.gitignore` conferidos via terminal (`.env.example` rastreável, `.env` ignorado). Commit só após aprovação | OK |
| 2026-12-16 | 1 — Banco | Migrations aplicadas em Postgres 16 local com shim Supabase (`tests/db/supabase-shim.sql`); RLS ativo em 20/20 tabelas | OK |
| 2026-12-16 | 1 — Banco | `tests/db/validation.sql`: 10 passos da Parte 3.4 + RLS (sales/admin/inativo/anon), dedup, normalização, coerência deal/empresa, aprovação de mensagens, não contatar, idempotência, histórico, bloqueio de segredos | 34/34 OK |
| 2026-12-16 | 1 — Banco | ROLLBACK do script não deixa linhas residuais | OK |
| 2026-12-16 | 1 — Banco | Supabase real, 4 migrations: validação falhou — `permission denied for table services` (projeto novo sem GRANTs padrão) | Corrigido (migration `grants`; shim atualizado e reproduz o erro) |
| 2026-12-16 | 1 — Banco | Supabase real após `grants`: `validation_remote.sql` | 33/33 OK |
| 2026-12-16 | 1 — Banco | Advisors: 3 SECURITY DEFINER expostos, 3 políticas initplan, 14 FKs sem índice | Corrigido (migration `hardening`) → segurança 0; performance só "unused_index" (esperado, banco vazio) |
| 2026-12-16 | 1 — Banco | Supabase real após `hardening`: `validation_remote.sql`; contagem pós-teste (users/profiles/companies/logs = 0) | 33/33 OK, sem resíduos |
| 2026-12-16 | 1 — Banco | Catálogo: migrations `service_catalog` + seed; local aplicado 2× (idempotente); Supabase: 10 serviços (0 incompletos), 5 soluções, 18 vínculos; RLS 22/22; validação 33/33 local | OK |
| 2026-12-16 | 1 — Banco | Advisor de segurança após catálogo: só "Leaked password protection" (config de Auth no painel) | Pendente (usuário) |
| 2026-12-16 | 2 — Fundação | `npm run lint`, `npm run typecheck`, `npm run build` (Next 16.5, Turbopack) | OK |
| 2026-12-16 | 2 — Fundação | Servidor standalone: 8 rotas 200, rota inexistente 404, CSS 200, sem header `x-powered-by` | OK |
| 2026-12-16 | 2 — Fundação | `/api/health` com Supabase inacessível (rede do ambiente de teste bloqueia supabase.co) → 503 + "Falha" | OK (caminho de erro) |
| 2026-12-16 | 2 — Fundação | `/api/health` contra endpoint Supabase simulado local (verifica header `apikey`) → 200 + "Conectado" | OK (caminho de sucesso) |
| 2026-12-16 | 2 — Fundação | Playwright/Chrome: navegação por clique marca item ativo; menu mobile abre e fecha ao navegar; sem overflow horizontal em 390px; capturas desktop 1440px e mobile | OK (corrigido overflow no mobile) |
| 2026-12-16 | 2 — Fundação | Bundle do navegador: 0 ocorrências de segredos | OK |
| — | 2 — Fundação | Conexão real com Supabase a partir do app | Pendente: validar no VPS ou na máquina do usuário (`npm run dev` → /configuracoes) |
| 2026-12-16 | 3 — Auth | Vitest: 25 testes (redirecionamento aberto em 14 casos, validação de login/senha/perfil, parser e formatação dos indicadores) | 25/25 OK |
| 2026-12-16 | 3 — Auth | Lint, typecheck, build | OK |
| 2026-12-16 | 3 — Auth | Proxy sem sessão: 6 rotas protegidas → 307 `/login?next=…`; rotas públicas 200; ícones/brand 200; cookie de sessão adulterado → 307 | OK |
| 2026-12-16 | 3 — Auth | `?next=https://evil.com` → campo next = `/` | OK |
| 2026-12-16 | 3 — Auth | Navegador: validação de campos vazios; e-mail preservado após erro; `/auth/confirm` sem token / tipo inválido → "Link inválido"; com token → botão "Continuar" (não consome no GET) | OK |
| 2026-12-16 | 3 — Auth | Falha de rede no login mostrava "E-mail ou senha inválidos" | Corrigido → mensagem de conexão |
| 2026-12-16 | 3 — Auth | Revisão: ações não checavam perfil ativo; faltavam cabeçalhos de segurança | Corrigido (`getActionUser` checa `active`; X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, HSTS) |
| 2026-12-16 | 3 — Dashboard | `tests/db/metrics_check.sql` local e **Supabase real**: 10 valores conferidos com dados controlados, inativo vê 0, anon bloqueado (rollback) | OK |
| 2026-12-16 | 3 — Dashboard | Advisors de segurança após migration | Só "Leaked password protection" (config do painel) |
| 2026-12-16 | 3 — Auth | Usuário (Windows, localhost): e-mail de recuperação via Resend → /auth/confirm → definir senha → Dashboard com sessão e indicadores reais | OK |
| 2026-12-16 | 4 — CRM | Vitest: 42 testes (normalização TS = SQL em 9 casos, schemas de empresa/contato, URL `javascript:` rejeitada, sanitização de busca, aspas em filtros PostgREST, textos da linha do tempo) | 42/42 OK |
| 2026-12-16 | 4 — CRM | Normalização TS conferida contra `normalize_domain`/`normalize_phone` no Postgres | Idêntica |
| 2026-12-16 | 4 — CRM | Build: erro de prerender em `/empresas/[id]` (`usePathname` fora de Suspense) | Corrigido (D-023) |
| 2026-12-16 | 4 — CRM | Lint, typecheck, build (23 páginas); rotas novas sem sessão → 307 login; parâmetros maliciosos na URL não quebram | OK |
| 2026-12-16 | 4 — CRM | Usuário: cadastro, edição, contatos, histórico, duplicata, busca, arquivamento e Dashboard | OK |
| 2026-12-16 | Hunter | `tests/db/hunter_check.sql` local e **Supabase real**: soma mensal por SKU, RLS (autor obrigatório, sem update, inativo=0, anon bloqueado) | OK |
| 2026-12-16 | Hunter | Vitest: 55 testes (conversão Google→empresa, fechadas/inválidas ignoradas, URL não-http descartada, páginas por quantidade, dedup por ID/domínio/telefone, nunca por nome, repetidos no lote) | 55/55 OK |
| 2026-12-16 | Hunter | Lint, typecheck, build (25 páginas); advisors de segurança sem alertas novos | OK |
| — | Hunter | Chamada real à Places API e gravação no CRM | Pendente: chave do usuário + teste local (rede deste ambiente bloqueia places.googleapis.com) |
| 2026-12-16 | Deploy | Simulação da imagem: `npm ci` limpo, build com build args, servidor standalone só com env de runtime → /login 200, ícones 200, rota protegida 307, healthcheck OK; contexto sem `.env.local` | OK |
| 2026-12-18 | Deploy | Usuário: `bash atualizar.sh` no VPS → https://crm.vexaflows.com com HTTPS, login, Dashboard; Status: Supabase conectado (626 ms), Google Places conectado | OK |
| 2026-12-18 | 5 — Pipeline | Vitest: 78 testes (12 etapas, valores em R$ com milhar/decimal, datas no fuso de Brasília, atrasadas, schemas de oportunidade/tarefa/proposta, "Perdido" exige motivo) | 78/78 OK |
| 2026-12-18 | 5 — Pipeline | `tests/db/pipeline_check.sql` (Postgres local, mesmas migrations): criar/mover oportunidade, tarefa herda empresa, concluir/reabrir, proposta enviada sincroniza sem regredir, coerência entre empresas, receita no dashboard, arquivar sim/excluir não, histórico | 11/11 OK |
| 2026-12-18 | 5 — Pipeline | Mesmo script no Supabase real | Pendente: o conector pediu confirmação do usuário e expirou |
| 2026-12-18 | 5 — Pipeline | Lint, typecheck, build (28 páginas) | OK |

### Ajuste Etapa 5 — Nova oportunidade
- typecheck, lint, 78 testes unitários e build OK; rota `/pipeline/nova` gerada. Teste manual em produção: pendente (usuário).
| 2026-12-18 | 8 — IA | `tests/db/ai_check.sql` local: autor obrigatório, gasto dia/mês, sem update/delete, orçamento só admin (upsert), inativo e anon bloqueados | AI_OK |
| 2026-12-18 | 8 — IA | Vitest `ai.test.ts` (26): preços/custo, pior caso, modelo/provedor por tarefa, orçamento, roteador (sucesso, não configurado, bloqueio, saída inválida, erro registrado), provedor Claude com fetch simulado **só no teste** (pedido, 401, 400, sem créditos, 529 + nova tentativa, resposta cortada, rede), schema de ferramenta, formulário | 104/104 OK |
| 2026-12-18 | 8 — IA | Migration aplicada no Supabase real; advisors sem alertas novos; lint, typecheck, build OK | OK |
| 2026-12-18 | 8 — IA | Chamada real ao Claude ("Testar conexão") em produção pelo usuário: claude-haiku-5-5, 609/71 tokens, US$ 0,000096, 850 ms, registrada em `ai_logs` com autor | OK |
| 2026-12-18 | 8 — IA | Orçamento gravado no Supabase real: global/mês US$ 5,00 ativo, sem limite diário; modelos padrão Haiku; 104 testes OK | OK |
| 2026-12-18 | Hunter | 1ª busca real em produção pelo usuário: 19 empresas (clínicas odontológicas, Brasília), 1 requisição, 0 duplicatas por ID/domínio, 3 sem site, 0 sem telefone | OK |
| 2026-12-18 | 9 — Auditor | `tests/db/auditor_check.sql` local: versão, autor, nota copiada para a empresa, histórico resumido (sem "Empresa atualizada"), imutável para vendedor, inativo bloqueado; regressão pipeline/hunter/ai/métricas OK | AUDITOR_OK |
| 2026-12-18 | 9 — Auditor | Vitest `auditor.test.ts` (42): site próprio × redes sociais, limpeza de utm, celular BR, bloqueio de IPs internos (SSRF), HTML→texto, sinais (WhatsApp/form/Instagram/e-mail/agendamento), links internos, prompt e fontes, saneamento (fonte/serviço inventado), notas e faixas, justificativa; timeline e ordenação | 146/146 OK |
| 2026-12-18 | 9 — Auditor | Migration aplicada no Supabase real; advisors sem alertas novos; lint, typecheck, build OK | OK |
| 2026-12-18 | 9 — Auditor | Análise real em produção pelo usuário: 6.023/1.672 tokens, US$ 0,0014 (Haiku), resultado aprovado | OK |
| 2026-12-18 | 10 — SDR | `tests/db/sdr_check.sql` local: aprovação com autor, envio só de aprovada, edição de aprovada volta a rascunho, enviada imutável, não contatar bloqueia, histórico sem texto; regressões OK | SDR_OK |
| 2026-12-18 | 10 — SDR | Vitest `sdr.test.ts` (14): canal por dados, prompt (remetente, canal, fatos, hipóteses, recomendado), schema, avisos (link/preço/garantia/tamanho/marcador), código de serviço, links wa.me/mailto, edição | 160/160 OK |
| 2026-12-18 | 10 — SDR | Migration aplicada no Supabase real; advisors sem alertas novos; lint, typecheck, build (30 páginas); /abordagens sem sessão → 307 login | OK |
| 2026-12-18 | 10 — SDR | Geração real com Claude + aprovar/enviar em produção | Pendente (usuário) |
| 2026-12-18 | 10 — SDR | Usuário em produção: geração OK (402 caracteres); número fixo sem WhatsApp detectado no envio → ajustes: mensagens mais curtas, aviso de fixo, botão "Número sem WhatsApp"; 161 testes OK | Ajustado |
| 2026-12-18 | 10 — SDR | Limpeza autorizada pelo usuário: removidos do Supabase os 3 registros do teste da Odontotal (abordagem "enviada", interação, oportunidade) e suas linhas no histórico; análise e nota mantidas | OK |
| 2026-12-18 | 6 — n8n | Vitest `automation.test.ts` (12): tamanho mínimo e comparação do segredo, payloads válidos/recusados (operação desconhecida, lote > 10, campos misturados, nota fora da faixa, id com injeção), cabeçalhos | 173/173 OK |
| 2026-12-18 | 6 — n8n | HTTP no build de produção: sem segredo → 503; chave errada/ausente → 401; JSON inválido → 400; payload inválido → 400; > 20 KB → 413; sem service role → 503; GET → 405; páginas seguem exigindo login | OK |
| 2026-12-18 | 6 — n8n | Migration aplicada no Supabase real; refatoração Hunter/Auditor/SDR sem regressão (lint, typecheck, build 32 páginas); 3 workflows validados pelo SDK do n8n e criados inativos | OK |
| 2026-12-18 | 6 — n8n | Execução real de WF04 (SDR) | Pendente (usuário, opcional) |
| 2026-12-18 | 6 — n8n | 1º teste do usuário: n8n recebeu e chamou o CRM (chave OK), mas o CRM gravou com a chave publishable colada em SUPABASE_SERVICE_ROLE_KEY (PATCH 401 nos logs do Supabase). Ajuste: Automações detecta chave pública; API devolve erro de banco em vez de 404 | Corrigir .env |
| 2026-12-18 | 6 — n8n | Teste ponta a ponta CRM → n8n (VPA_WF00) → CRM em produção pelo usuário: "Concluída · n8n respondeu" | OK |
| 2026-12-18 | 6 — n8n | VPA_WF02_Auditor executado pelo usuário: audit.request lote 5 → 5/5 concluídas em 57 s (notas 43, 69, 47, 45, 81) | OK |
| 2026-12-18 | 11 — Follow-up/Relatórios | `tests/db/reports_check.sql` local com dados controlados: 5 sugestões corretas (exclui respondida e "não contatar"), tarefa esconde sugestão e não duplica, funil 6/4/3/2/1/1/2/1, vendas (1 ganha, 1 perdida, receita 1000, 50%), motivos, IA (0,75; 2 chamadas; 1 erro), propostas e campanha (3/3/61,7/2/1/1/1); regressões OK | REPORTS_OK |
| 2026-12-18 | 11 — Follow-up/Relatórios | Vitest `reports.test.ts` (6): chave de sugestão, tarefa (título, prioridade, vencimento em Brasília), período, percentuais, funil | 179/179 OK |
| 2026-12-18 | 11 — Follow-up/Relatórios | Migration aplicada no Supabase real; dados reais: funil 20/6/1/1/0/0/0/0, IA US$ 0,0096 (9 chamadas), campanha "Teste 1" 19 encontradas, nota média 59; 1 sugestão (OdontoMaxx lead quente); build 34 páginas | OK |
| 2026-12-18 | 11 — Follow-up/Relatórios | Teste de uso em produção | Pendente (usuário) |
| 2026-12-18 | Bot WhatsApp | `tests/db/bot_check.sql` local: configuração única (só admin altera), conversa assumível por usuário ativo, mensagens só pelo servidor, id externo único, telefone validado, anon bloqueado | BOT_OK |
| 2026-12-18 | Bot WhatsApp | Vitest `bot.test.ts` (31) + Gemini/bot em `ai.test.ts` (4) + operações em `automation.test.ts`: janela, aquecimento, intervalo, freio, "SAIR", webhook UazAPI (texto/áudio/imagem/ignorados), divisão da resposta, digitando, histórico, variantes de número; Gemini (pedido JSON + áudio, bloco de código, 429 com nova tentativa), custo zero no gratuito | 214/214 OK |
| 2026-12-18 | Bot WhatsApp | Migration aplicada no Supabase real; build 36 páginas; workflows WF05/WF06 validados e criados inativos | OK |
| 2026-12-18 | Bot WhatsApp | Conversa real (UazAPI + Gemini) e primeiro contato automático | Pendente (usuário: inbox nova + chaves) |
| 2026-12-19 | Bot WhatsApp | 1ª mensagem real: webhook OK, token OK, mas 403 ao gravar conversa (tabelas novas sem GRANT para service_role). Corrigido com migration `bot_service_grants`; `service_role_check.sql` no Supabase real → 0 tabelas sem permissão | Corrigido |
| 2026-12-19 | Bot WhatsApp | 2º teste: conversa gravada e áudio baixado; Gemini respondeu HTTP 402 (chave em projeto com cobrança pré-paga sem saldo) → bot transferiu para humano e avisou (fluxo de falha OK). Telefone do usuário estava cadastrado na empresa "Consórcios Primavia" → conversa vinculada a ela. Ajuste: mensagem clara para 402 | Ação do usuário |
| 2026-12-19 | Bot WhatsApp | Correção pós-teste: conversa do dono desvinculada da "Consórcios Primavia" e oportunidade dela devolvida para "Qualificado" (Supabase real, conferido) | OK |
| 2026-12-19 | Bot WhatsApp | Vitest `bot-engine.test.ts` (34 cenários, banco simulado em memória + UazAPI/IA simuladas): número do dono nunca vinculado (caso Primavia), cliente que só escreve não mexe no pipeline, número em 2 empresas, empresa abordada tem prioridade, variante sem 9, arquivada, sem duplicar conversa/interação, mensagem duplicada, token errado, enviada por nós/API/reação/grupo, SAIR (abordado × não abordado), reabrir encerrada; junta mensagens e responde uma vez, respostas desligadas, conversa com humano, contexto da empresa certa/sem vínculo, transferência (tarefa + aviso ao dono), falha da IA, sem interesse, áudio, resposta em 2 partes; primeiro contato: desligado/sem responsável/fora da janela, escolha do lead (9 exclusões), registros do envio, intervalo, rascunho existente, limite do aquecimento, falhas → rejeitada → freio + aviso, 3 saídas → pausa | 249/249 OK |
| 2026-12-19 | Bot WhatsApp | Limpeza autorizada ("continua"): removidas a interação [áudio], a tarefa de teste e as linhas de histórico do teste na Consórcios Primavia; telefone da Primavia corrigido pelo usuário | OK |
| 2026-12-19 | 12 — Auditoria | npm audit 0; varredura de segredos no histórico Git 0; RLS em todas as tabelas; anon sem acesso a tabelas; service_role OK; Server Actions protegidas; advisors (1 alerta de segurança: senhas vazadas; performance só informativo) — relatório `docs/AUDIT.md` | OK |
| 2026-12-19 | 12 — Auditoria | Migration `function_privileges`: local, todos os roteiros SQL passam (validation sem falhas, VALIDACAO_OK 33, PIPELINE/AUDITOR/SDR/AI/HUNTER/METRICAS/REPORTS/BOT_OK); Supabase real: anon sem EXECUTE em nenhuma função, authenticated/service_role mantêm normalize_* | OK |
| 2026-12-19 | 12 — Auditoria | `deploy/backup.sh` com docker simulado: cria dump (pasta 700, arquivo 600), mantém 14 mais recentes, falha sem URL; `bash -n` nos dois scripts | OK |
| 2026-12-19 | 12 — Auditoria | Roteiros SQL antigos atualizados: usuário grava ai_logs/auditoria só em nome próprio (regras D-035/D-042) | OK |
| 2026-12-19 | 12 — Auditoria | `deploy/enviar-drive.sh` com docker simulado: envia o dump mais recente, pula se o último envio tem <14 dias, envia de novo após 15 dias, sempre com escopo drive.file, falha sem configuração | OK |
| 2026-12-19 | 12 — Backup Drive | `/privacidade` pública: 200 sem login (build de produção), rota privada `/bot` continua redirecionando para login; `npm run check` OK | OK |
| 2026-12-19 | 12 — Backup Drive | Produção: backup diário ativo no VPS e primeira cópia enviada ao Google Drive (vexaflows@gmail.com), confirmada pelo usuário | OK |
| 2026-12-19 | Bot (produção) | Conversa real com Gemini 3.5 Flash-Lite: 4 respostas com sucesso (~0,8 s, custo 0), 2 mensagens seguidas agrupadas numa resposta, conversa sem vínculo com empresa (D-058) e encerrada ao "não sei se tenho interesse". Falta: áudio e passagem para humano | OK parcial |
| 2026-12-19 | Bot | Vários sócios (notify_phones): 5 testes novos (aviso aos dois, falha em um não impede o outro, sócio nunca vinculado nem abordado, com/sem 9); 254/254 unitários, `npm run check` OK, bot_check local OK; migration aplicada no Supabase, constraint recusa número inválido | OK |
| 2026-12-19 | 13.1/13.2 Agenda | `agenda-slots` (10): antecedência, fim de faixa, fim de semana, intervalo de 15 min, feriado, limite de dias, fuso UTC-3, revalidação, 3 opções variadas | OK |
| 2026-12-19 | 13.1/13.2 Agenda | `agenda-service` (8): Google + CRM bloqueiam, marcação com Meet ligada à empresa/conversa, horário ocupado/fora da grade recusado sem evento, Google fora do ar, corrida (banco recusa → evento apagado), cancelar remove do Google, falha no Google mantém marcada | OK |
| 2026-12-19 | 13.1/13.2 Agenda | `agenda-google` (2): link OAuth (offline, escopos, callback), token cifrado AES-GCM com IV aleatório e recusa de adulteração | OK |
| 2026-12-19 | 13.1/13.2 Agenda | `agenda_check.sql` local: sobreposição recusada pelo banco (encostada ok, cancelada libera), reunião só pelo servidor, credencial do Google inacessível, regras/horários só admin, bloqueio em nome próprio, anon bloqueado → AGENDA_OK. Demais roteiros SQL OK. Supabase: 0 privilégios TRUNCATE/TRIGGER/REFERENCES para anon/authenticated, anon sem acesso, authenticated sem acesso a google_credentials | OK |
| 2026-12-19 | 13.1/13.2 Agenda | Build de produção: /agenda e /api/google/* exigem login (307 → /login); 274/274 unitários; `npm run check` OK | OK |
| 2026-12-19 | 13 — Correção | /agenda caía em produção: a página (servidor) importava a constante WEEKDAYS de um arquivo "use client" (vira referência de cliente). Movida para `slots.ts`. Revisão do sistema inteiro: nenhum outro caso. Nova guarda `client-boundary` (falha se um arquivo do servidor importar valor não-componente de "use client" ou usar eventos) — comprovado que detecta o erro original; 276/276 | OK |
| 2026-12-19 | 13 — Correção | Conexão do Google funcionou (credencial salva para vexaflows@gmail.com), mas o retorno ia para 0.0.0.0:3000: route handlers usavam request.url (endereço interno do container). Novo `publicUrl` (APP_URL → CRM_DOMAIN → cabeçalhos do proxy) nas rotas do Google e em /auth/inativo (mesmo erro latente). 5 testes + guarda que proíbe `new URL(…, req.url)` em rotas; 281/281 | OK |
| 2026-12-19 | 13 — Agenda flexível | `parseRanges` (vários formatos, sobreposição/inválido recusados), 8–12 + 15–19 pula o intervalo, horário especial por data substitui o semanal só naquele dia (inclusive sábado), bloqueio de algumas horas; serviço usa horário especial; AGENDA_OK com horário especial em nome próprio; 287/287, `npm run check` OK | OK |
