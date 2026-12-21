-- Números que o bot nunca responde (nem mensagem nem ligação). Os WhatsApps dos sócios (notify_phones) também são ignorados.
-- Pedido do usuário: parar de responder 3 números (2 sócios + 1 da lista). Números reais omitidos do repositório; o valor aplicado em produção é o real.
alter table public.bot_settings add column ignore_phones text[] not null default '{}'
  check (cardinality(ignore_phones) <= 20);
update public.bot_settings set ignore_phones = array['5561988880003'] where id;
comment on column public.bot_settings.ignore_phones is 'Números que o bot não responde (além dos sócios).';

-- conversas já abertas com esses números deixam de ter bot/retomadas
update public.conversations set status = 'closed', bot_paused_until = null, resume_at = null
where status in ('bot', 'human') and phone in ('5561999990002', '5561999990001', '5561988880003', '556199990002', '556199990001', '556188880003');
