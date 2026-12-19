# Auditoria final — Etapa 12 (2026-12-19)

**Atualização 2026-12-19 (autorizado pelo usuário):** itens 1, 4 e 6 corrigidos; itens 2 e 3 feitos pelo usuário. Item 5 (teste real do bot) pendente.

Escopo do manual: segurança, banco, RLS, integrações, webhooks, permissões, erros, performance, responsividade, logs, custos,
funcionalidades incompletas. Nenhuma correção foi aplicada sem autorização (itens marcados "proposta").

## Verificado e OK
| Área | Verificação | Resultado |
|---|---|---|
| Dependências | `npm audit --omit=dev` | 0 vulnerabilidades |
| Segredos | histórico do Git (todos os commits) por chaves Supabase/Google/Anthropic/Resend e arquivos `.env` | nada encontrado |
| Variáveis públicas | só `NEXT_PUBLIC_SUPABASE_URL` e a chave publishable no cliente | OK |
| Service role | usada só em `/api/internal/v1`, após checar o segredo | OK |
| Server Actions | todas que alteram dados começam com `getActionUser()` (login/recuperação são públicas por natureza) | OK |
| RLS | todas as tabelas de `public` com RLS; `anon` sem SELECT/INSERT em nenhuma tabela | OK |
| Permissões do servidor | `tests/db/service_role_check.sql` → 0 tabelas sem permissão | OK (corrigido em 19/12) |
| Funções privilegiadas | 5 SECURITY DEFINER (`is_active_user`, `is_admin`, `handle_new_user`, `guard_profile_update`, `log_activity`), todas com `search_path` fixo | OK |
| API interna | segredo ≥ 32 caracteres, comparação em tempo constante, validação zod, limite de tamanho, idempotência | OK |
| Webhook do bot | valida o token da inbox no corpo; mensagens duplicadas ignoradas | OK |
| Custos | IA com limite mensal (US$ 5) e bloqueio antes da chamada; Google Places com teto de 900/mês; Gemini gratuito | OK |
| Testes | 249 unitários + 9 roteiros SQL; build de produção (36 páginas) | OK |
| Banco | 14 MB de 500 MB do plano Free | OK |
| Deploy | `restart: unless-stopped`, healthcheck, usuário não-root, cabeçalhos de segurança | OK |

## Problemas por prioridade
### Alta
1. **Sem backup do banco.** O plano Free do Supabase não tem backups baixáveis; a recomendação oficial é exportar com `supabase db dump` e guardar fora.
   **Proposta:** script no VPS (diário, 3h) que faz `pg_dump` e guarda os últimos 14 arquivos em `/opt/vexa-prospect-ai/backups` (precisa da senha do banco no `deploy/.env` — você cola, eu não vejo).
2. **Proteção contra senhas vazadas desligada** no Supabase Auth (único alerta de segurança do Supabase). Ação sua: Authentication → Policies/Passwords → ativar.

### Média
3. **Configurações pendentes desde as etapas anteriores (confirmar):** Site URL do Supabase = `https://crm.vexaflows.com`; cadastro público desligado (só convite); chave do Google Places restrita ao IP do VPS; chave do Resend trocada (apareceu num print).
4. **Logs do Docker sem limite de tamanho** — com o tempo podem encher o disco do VPS. **Proposta:** `logging: max-size 10m, max-file 3` no `docker-compose.yml` (impacto: só reinicia o container do CRM no próximo `atualizar.sh`; n8n não é tocado).
5. **Teste real do bot ainda não concluído** (chave do Gemini trocada; falta uma conversa completa com resposta).

### Baixa
6. Funções de gatilho e `normalize_*` executáveis por `anon` (não expõem dados; higiene). **Proposta:** migration revogando.
7. Webhook do bot é público (sem cabeçalho): quem souber a URL gera execuções no n8n, mas o CRM recusa sem o token da inbox. Aceitável; monitorar.
8. 39 índices ainda não usados e 1 FK sem índice em `bot_settings` (avisos informativos; volume baixo). Revisar daqui a alguns meses.

## Funcionalidades incompletas / fora do escopo atual
- Provedor OpenAI: contrato pronto, não implementado (não necessário).
- Hunter agendado: depende de campanhas com várias regiões/termos (D-050).
- Análise de respostas fora do WhatsApp (e-mail/Instagram): não integrada.
- Envio de e-mail das abordagens: manual (botão "Abrir no e-mail").
