# Workflows n8n — Vexa Prospect AI

Criados em 2026-12-18 na instância `https://n8n.vexaflows.com` (projeto pessoal "Vexa Flows"), **inativos**.
Exports JSON (sem credenciais) em cada pasta — importar no n8n com "Import from file". Os workflows existentes
(`Agente_Financeiro`, `Vexa_Webhook_Stripe`, `Vexa_Assinaturas_Avisos`, `Gerar Relatorio PDF`) não foram tocados.

| Workflow | ID | O que faz |
|---|---|---|
| `VPA_WF00_Teste_Integracao` | `oFxdEBnBZpPtHt7i` | Webhook `POST /webhook/vpa-integracao-teste` (header `x-vexa-key`) → confirma no CRM (`request.complete`). |
| `VPA_WF02_Auditor` | `zm0QcnvkcN6Ky8AA` | Dias úteis 9h–17h, de hora em hora: `audit.request {pending_limit: 5}`. |
| `VPA_WF04_SDR` | `4el7MWA1mkrkmPzD` | Dias úteis 10h e 15h: `outreach.generate {min_score: 70, limit: 5}` (só rascunhos). |
| `VPA_WF05_Bot_Saida` | `mb4G5S6O5CKJEGo8` | A cada 5 min, dias úteis 9h–18h: `whatsapp.outreach_tick` (CRM aplica janela, intervalo, limites e freio). |
| `VPA_WF06_Bot_Entrada` | `4BtSkiZrKzoCDjHo` | Webhook `POST /webhook/vpa-whatsapp-bot` (configurar no Orkesio) → `whatsapp.inbound` → espera 8 s → `whatsapp.process`. Sem header de autenticação: o CRM valida o token da instância que vem no corpo. |

## Credencial
Todos usam **uma** credencial do tipo *Header Auth* chamada `VPA CRM key`:
- Name: `x-vexa-key`
- Value: o mesmo valor de `N8N_WEBHOOK_SECRET` do `deploy/.env` do CRM.

## Contrato
`POST https://crm.vexaflows.com/api/internal/v1` · header `x-vexa-key` · opcionais `x-vexa-workflow`, `x-vexa-execution`.
Corpo: `{ request_id (uuid), operation, payload }`. Mesmo `request_id` nunca executa duas vezes.
Ver `src/lib/automation/protocol.ts`.

## VPA_WF07_Bot_Rotinas (`I6MBS7H7wxfFwalq`)
A cada 15 min chama `whatsapp.followup_tick` (o CRM só envia em dias úteis 9h–18h de Brasília): retoma no máximo uma conversa parada por vez
(cliente que conversou: 24 h e +72 h; lead que nunca respondeu: 72 h; encerra 96 h após a última tentativa).
Segundo gatilho: a cada 5 min chama `meetings.remind_tick` (lembrete 2 h antes de cada reunião).
Após criar pela API, selecionar a credencial **VPA CRM key** nos **dois** nós HTTP e publicar.
