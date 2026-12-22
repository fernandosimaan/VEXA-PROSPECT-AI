-- Nota técnica do site (0–100, calculada em código, D-093) e pontos a melhorar, gravados em cada análise.
alter table public.audits
  add column site_score smallint check (site_score between 0 and 100),
  add column site_issues text[] not null default '{}' check (cardinality(site_issues) <= 12);
comment on column public.audits.site_score is 'Nota técnica do site (critérios Vexa, 0–100). Abaixo de 60 = deixando a desejar. Null = sem site próprio.';
comment on column public.audits.site_issues is 'Pontos a melhorar no site, em linguagem para o cliente.';
