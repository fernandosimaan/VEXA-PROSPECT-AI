# INTEGRATIONS — Vexa Prospect AI

## Estado encontrado (16/12/2026)
- **Supabase**: projeto dedicado **VEXA PROSPECT AI** (`ifwgmcwqcvbiswcbzxyi`, sa-east-1, org "Vexa Flows", Free). URL: `https://ifwgmcwqcvbiswcbzxyi.supabase.co`. O conector MCP do Claude hoje só acessa a outra organização (Agente Financeiro) — migrations são aplicadas pelo usuário (SQL Editor/CLI) até o conector ser autorizado na org "Vexa Flows".
- **n8n**: instância existente e funcional (via MCP). Workflows Vexa ativos: `Vexa_Webhook_Stripe`, `Vexa_Assinaturas_Avisos`, `Agente_Financeiro`, `Gerar Relatorio PDF`. Não serão alterados.
- **GitHub**: `fernandosimaan/VEXA-PROSPECT-AI` (público). Conta GitHub ainda não vinculada ao Claude — push feito pelo usuário até o vínculo.

- **Domínio**: `crm.vexaflows.com` (Cloudflare DNS only → VPS `2.25.166.228`, mesmo host do n8n).
- **VPS** (diagnóstico 2026-12-16): Traefik `n8n-traefik-1` na rede `n8n_default`, certresolver `mytlschallenge` (Let's Encrypt HTTP-01 na porta 80, redireciona 80→443), entrypoint `websecure`. Também publica o WordPress (`vexaflows.com`). 3,8 GB RAM, 39 GB livres. CRM instalado em `/opt/vexa-prospect-ai`.

## Google Places (Hunter)
- Endpoint: `POST https://places.googleapis.com/v1/places:searchText`, headers `X-Goog-Api-Key`, `X-Goog-FieldMask` (ver `src/lib/hunter/places.ts`).
- Cobrança: telefone/site ⇒ SKU **Text Search Enterprise** (1.000 req/mês grátis; cada req ≤ 20 empresas). Uso registrado em `public.places_usage`.
- Chave: só servidor (`GOOGLE_PLACES_API_KEY`), restrita à Places API (New); no VPS, restringir também por IP.
- Termos: ver D-025.

## Responsabilidades
| Integração | Uso | Credencial |
|---|---|---|
| Supabase | Dados, Auth, RLS, histórico | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server) |
| n8n | Orquestração, agendamento, campanhas | `N8N_BASE_URL`, `N8N_WEBHOOK_SECRET` |
| Google Places (New) | Descoberta de empresas | `GOOGLE_PLACES_API_KEY` (usar só no n8n/servidor) |
| Anthropic | Análise comercial complexa | `ANTHROPIC_API_KEY` |
| OpenAI | Alternativa | `OPENAI_API_KEY` |
| Gemini | Alternativa | `GOOGLE_AI_API_KEY` |
| GitHub | Versionamento | — |

## Integração n8n (Etapa 6 — implementada, ver D-047 a D-050)
- **n8n → CRM**: `POST https://crm.vexaflows.com/api/internal/v1` com header `x-vexa-key` (= `N8N_WEBHOOK_SECRET`, 32+ caracteres; opcionais `x-vexa-workflow`, `x-vexa-execution`).
  Corpo `{ request_id (uuid), operation, payload }`. Operações: `campaign.start {campaign_id}`, `audit.request {company_id[, force]} | {pending_limit ≤ 10}`, `outreach.generate {company_id} | {min_score, limit ≤ 10}`, `execution.status {request_id}`, `request.complete {request_id, ok, result?, error?}`.
  Respostas: 401 chave errada · 400 JSON/payload inválido · 413 > 20 KB · 503 integração/service role não configurados · 200 `{status, result}`; mesmo `request_id` → `duplicate: true` sem reexecutar.
- **CRM → n8n**: teste em Automações → `POST N8N_WEBHOOK_URL` (header `x-vexa-key`) → workflow `VPA_WF00` confirma com `request.complete`.
- O n8n **não** acessa o Supabase: o CRM grava tudo com a service role (só no servidor). Registro em `automation_requests` + `automation_logs`; tela **Automações** (admin).
- Workflows criados (inativos) e exports JSON em `n8n/` — ver `n8n/README.md`.

## Restrições
- Google Places: respeitar termos de uso, armazenamento (place_id pode ser guardado; demais campos com política de atualização) e atribuição.
- Instagram: sem acesso a DMs sem integração oficial autorizada.
- Nenhum envio de mensagem sem aprovação humana.

## Camada de IA (Etapa 8)
- Código: `src/lib/ai/core.ts` (contrato, preços, orçamento, roteador), `providers/anthropic.ts`, `router.ts` (`runAi`, server-only).
- Claude: `POST https://api.anthropic.com/v1/messages`, `anthropic-version: 2023-06-01`, timeout 90 s, ferramenta forçada para JSON.
- Configuração no VPS (`deploy/.env`): `ANTHROPIC_API_KEY` (obrigatória), `AI_MONTHLY_BUDGET_USD` (padrão 5), `AI_MODEL_AUDIT|LEAD_SCORE|SDR_DRAFT` (opcionais). Depois: `bash atualizar.sh`.
- Créditos: a API da Anthropic é pré-paga (console.anthropic.com → Billing). Sem saldo, o teste mostra "Conta sem créditos".
- Limite no próprio console da Anthropic (spend limit) é uma segunda proteção recomendada, além do orçamento do CRM.
