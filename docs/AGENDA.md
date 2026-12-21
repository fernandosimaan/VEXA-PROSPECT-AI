# Agenda de reuniões (Etapa 13)

Reuniões de 30 min com Google Meet no Google Agenda de vexaflows@gmail.com, marcadas pelo bot (13.3) ou pela equipe (página **Agenda**).

## Como um horário é considerado livre (`src/lib/agenda/slots.ts`, código convencional)
- Cabe inteiro numa faixa do dia, na grade de 30 min a partir do início da faixa. Faixas do dia = **horário especial da data** (`agenda_date_hours`) se houver; senão as faixas semanais (`agenda_availability`; padrão seg–sex 9h–12h e 14h–18h). Cada dia aceita vários intervalos, digitados livremente ("8-12, 15-19").
- Respeita antecedência mínima (3 h) e limite de dias à frente (14). Quando o cliente pede uma época ("janeiro", "depois do carnaval",
  "dia 12/01"), a busca começa nessa época (`preferenceStart`) e vai pelos mesmos 14 dias; a marcação revalida o horário mesmo
  além do limite. Se o dia da semana pedido não tiver horário no período, procura o mesmo pedido nos 14 dias seguintes.
- Não oferece feriados nacionais, Dia do Evangélico (DF), Carnaval, Sexta-feira Santa, Corpus Christi nem vésperas de Natal e
  Ano-Novo (`src/lib/calendar/holidays.ts`). Para atender num desses dias, cadastre um **horário especial da data**: ele vale mais.
- Não toca nenhum bloqueio (`agenda_blocks`: dia inteiro, vários dias ou só algumas horas).
- Fica a ≥ 15 min de qualquer compromisso ocupado: reuniões `scheduled` do CRM **e** eventos do Google Agenda (freeBusy, inclui compromissos pessoais).
- Fuso fixo UTC-3 (Brasília não tem horário de verão desde 2019).

## Marcação (`src/lib/agenda/service.ts`)
1. Recalcula os horários livres (revalidação) → se ocupou, recusa.
2. Cria o evento no Google com link do Meet (sem convidados; o cliente recebe o link pelo WhatsApp).
3. Grava em `meetings`. O banco tem restrição de exclusão (`meetings_no_overlap`): duas reuniões ativas nunca se sobrepõem, mesmo com dois clientes escolhendo ao mesmo tempo. Se a gravação falhar, o evento do Google é apagado.
Cancelar remove do Google primeiro; se o Google falhar, a reunião continua marcada (sem divergência).

## Conexão com o Google
- Google Cloud (projeto do backup) → Calendar API ativada → escopos `calendar.events` e `calendar.freebusy` → cliente **Aplicativo da Web** com redirecionamento `https://crm.vexaflows.com/api/google/callback`.
- `deploy/.env`: `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`.
- Agenda → **Conectar Google Agenda** (somente admin). Estado anti-CSRF em cookie httpOnly; acesso `offline` com `prompt=consent`.
- O token de renovação fica cifrado (AES-256-GCM, chave derivada do segredo do cliente) em `google_credentials`, tabela sem acesso para usuários (só service_role). Trocar o segredo do cliente exige conectar de novo.
- O Google mostra "app não verificado" (escopo sensível, app de uso próprio): Avançado → Acessar.

## Permissões
- Regras e horários semanais: só admin. Bloqueios: qualquer usuário ativo (em nome próprio). Reuniões: usuários leem/atualizam status; criação só pelo servidor (precisa do evento no Google).

## Lembrete (13.4)
`meetings.remind_tick` (n8n WF07, a cada 5 min, todo dia 6h–22h): para cada reunião `scheduled` que começa entre 5 min e 2 h a partir de agora e ainda sem lembrete, envia pelo WhatsApp "lembrar da nossa reunião hoje às HH:MM (30 min)" + link do Meet + "se precisar remarcar, é só me avisar". Uma vez por reunião (reserva em `reminder_sent_at`; se o envio falhar, libera para a próxima rodada). Não envia sem telefone, para quem pediu para sair ou "não contatar". Conversas que já tiveram reunião não recebem retomada automática (o acompanhamento é da equipe).
