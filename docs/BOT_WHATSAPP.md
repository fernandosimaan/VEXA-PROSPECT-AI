# Bot de WhatsApp — desenho (fase nova, D-037 / D-054+)

Definições do usuário (2026-12-18): número **novo e dedicado** (nova inbox no Orkesio/UazAPI); conversa com **Gemini, plano gratuito**;
primeira mensagem **automática** para leads com **nota ≥ 45**, celular e sem "não contatar"; aviso de transferência por **WhatsApp pessoal + tarefa urgente**.

## Fluxo
```
Orkesio (UazAPI) ──webhook──► n8n VPA_WF06 ──► CRM /api/internal/v1  whatsapp.inbound  (grava, sem IA)
                                   └─ espera 8 s ─► CRM whatsapp.process (junta mensagens seguidas, Gemini, responde)
n8n VPA_WF05 (a cada 5 min, dias úteis) ──► CRM whatsapp.outreach_tick (no máximo 1 primeiro contato por chamada)
CRM ──► UazAPI /send/text (envio) · /message/download (áudio/imagem)
```
Toda a regra fica no CRM (D-047). O n8n só agenda, recebe o webhook e espera.

## Regras de envio (anti-bloqueio)
- Janela: seg–sex, 9h–12h e 13h–18h (Brasília). Um primeiro contato por vez; intervalo aleatório 4–12 min.
- Aquecimento: semana 1 até 10/dia, semana 2 até 20/dia, depois o limite configurado (padrão 40).
- Só celular válido, nota ≥ mínimo (45), sem "não contatar", nunca abordado, sem conversa aberta.
- Freio: 3 erros de envio seguidos ou 3+ pedidos de "SAIR" no dia → pausa envios e avisa o dono.
- Respostas a quem já conversa têm prioridade e não contam no limite.

## Conversa
- Gemini recebe: regras, catálogo (sem preços), auditoria da empresa e as últimas 20 mensagens; responde JSON
  `{reply, handoff, handoff_reason, interest, summary}`.
- O bot se apresenta como assistente virtual (IA) da Vexa; não fala preço/prazo/desconto; não promete; respostas curtas.
- Transferência (preço, negociação, reclamação, pedido de humano, interesse alto em fechar): responde que o Fernando vai continuar,
  conversa vai para "humano" (bot para de responder), tarefa urgente no CRM e resumo no WhatsApp pessoal do dono.
- "SAIR"/"parar"/"não tenho interesse" → marca "não contatar", confirma uma vez e encerra.
- Áudio/imagem: baixados pela UazAPI e enviados ao Gemini (entende nativamente). Outros tipos: pede texto.
- Idempotência pelo id da mensagem da UazAPI; webhook validado pelo token da instância.
- Vínculo com empresa (D-058): dono nunca; empresa abordada pelo bot; ou única empresa com o número. Pipeline/histórico/"não contatar" só para leads abordados.
- Webhook no Orkesio: **formato antigo (v1)**, só "mensagem recebida", ignorar o que saiu pela API, só conversas individuais.

## Configuração (servidor)
`UAZAPI_BASE_URL`, `UAZAPI_INSTANCE_TOKEN` (inbox nova), `GEMINI_API_KEY`, `GEMINI_MODEL` (padrão `gemini-3.5-flash-lite`), `GEMINI_TIER=free`.
No CRM (Bot WhatsApp, admin): ligar respostas, ligar envios automáticos, nota mínima, limite diário, número pessoal para avisos.
Tudo começa **desligado**.
