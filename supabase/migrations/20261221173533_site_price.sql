-- Ajuste pedido pelo usuário: site sai por cerca de R$ 700 a R$ 1.000 (a faixa anterior, R$ 3.500–9.000, estava fora do mercado dele).
update public.services set price_min = 700, price_max = 1000 where name = 'Sites institucionais e landing pages';
