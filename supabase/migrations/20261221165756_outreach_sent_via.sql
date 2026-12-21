-- Por onde saiu a 1ª mensagem: 'bot' (envio automático), 'crm' (botão "Enviar pelo CRM", pelo número do bot)
-- ou 'manual' (enviada fora do sistema e marcada como enviada). Os envios pelo número do bot ('bot' + 'crm')
-- dividem o mesmo limite diário de aquecimento, para proteger o número de bloqueio.
-- Sem novos GRANTs: a coluna herda os privilégios da tabela (usuários ativos já atualizam outreach_messages; RLS inalterada).
alter table public.outreach_messages
  add column sent_via text check (sent_via is null or sent_via in ('bot', 'crm', 'manual'));

update public.outreach_messages set sent_via = case when auto_approved then 'bot' else 'manual' end
where status = 'sent' and sent_via is null;

create index outreach_messages_sent_via_idx on public.outreach_messages (sent_at) where status = 'sent' and sent_via in ('bot', 'crm');

comment on column public.outreach_messages.sent_via is 'bot = automático; crm = enviada pelo botão do CRM (número do bot); manual = enviada fora do sistema.';
