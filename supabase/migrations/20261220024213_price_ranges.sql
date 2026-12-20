-- Faixas de preço por serviço (referência interna; o bot só cita depois que o cliente insiste — bot_settings.price_reveal_after).
alter table public.services
  add column price_min   numeric(12,2) check (price_min is null or price_min >= 0),
  add column price_max   numeric(12,2) check (price_max is null or price_max >= price_min),
  add column monthly_min numeric(12,2) check (monthly_min is null or monthly_min >= 0),
  add column monthly_max numeric(12,2) check (monthly_max is null or monthly_max >= monthly_min);

update public.services s set price_min = v.pmin, price_max = v.pmax, monthly_min = v.mmin, monthly_max = v.mmax
from (values
  ('Agentes de IA para WhatsApp', 5000, 15000, 600, 2000),
  ('Sistemas de agendamento', 6000, 18000, 300, 1000),
  ('CRM e funil de vendas', 8000, 25000, 400, 1500),
  ('Automações e integração de processos', 3000, 12000, 300, 1200),
  ('Gestão de tráfego pago', 1500, 3000, 1500, 4000),
  ('Sites institucionais e landing pages', 3500, 9000, 150, 400),
  ('E-commerce e lojas virtuais', 8000, 25000, 300, 1200),
  ('Aplicativos e sistemas sob medida', 25000, 120000, 800, 3000),
  ('Dashboards e relatórios gerenciais', 4000, 15000, 300, 1000),
  ('Acompanhamento e otimização contínua', null, null, 800, 3000)
) as v(name, pmin, pmax, mmin, mmax)
where s.name = v.name;

alter table public.conversations add column price_asks smallint not null default 0 check (price_asks between 0 and 50);
alter table public.bot_settings add column price_reveal_after smallint not null default 3 check (price_reveal_after between 2 and 10);
