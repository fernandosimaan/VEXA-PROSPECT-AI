-- Cota extra de primeiros contatos só para o dia escolhido (D-099). Somada ao limite do aquecimento/configurado.
alter table public.bot_settings
  add column extra_quota smallint not null default 0 check (extra_quota between 0 and 30),
  add column extra_quota_on date;
comment on column public.bot_settings.extra_quota is 'Primeiros contatos extras permitidos em extra_quota_on (0–30).';
comment on column public.bot_settings.extra_quota_on is 'Dia (Brasília) em que a cota extra vale.';
