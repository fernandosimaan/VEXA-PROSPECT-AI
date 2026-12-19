-- Avisos do bot para mais de um sócio. Não destrutiva: owner_phone continua existindo (legado, não usado pelo app).
alter table public.bot_settings
  add column notify_phones text[] not null default '{}'
    check (cardinality(notify_phones) <= 5
           and (cardinality(notify_phones) = 0
                or array_to_string(notify_phones, ',') ~ '^55[0-9]{10,11}(,55[0-9]{10,11})*$'));

update public.bot_settings set notify_phones = array[owner_phone] where owner_phone is not null;

comment on column public.bot_settings.owner_phone is 'LEGADO: substituído por notify_phones.';
comment on column public.bot_settings.notify_phones is 'WhatsApps dos sócios que recebem avisos do bot (nunca vinculados a empresas, nunca abordados).';
