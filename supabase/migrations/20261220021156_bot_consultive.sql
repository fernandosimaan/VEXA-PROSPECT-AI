-- Bot consultivo: avaliação do site enviado pelo cliente (guardada na conversa) e diferenciais da Vexa editáveis no CRM.
alter table public.conversations
  add column reviewed_url text check (char_length(reviewed_url) <= 300),
  add column site_review  text check (char_length(site_review) <= 4000),
  add column reviewed_at  timestamptz;

alter table public.bot_settings
  add column differentials text not null default
'- Soluções sob medida para o negócio do cliente, não pacotes prontos.
- Tudo integrado com um só parceiro: site, WhatsApp, IA, CRM e automações conversando entre si.
- Foco em resultado: cada entrega pensada para gerar contatos, vendas ou economia de tempo, com medição.
- IA aplicada ao atendimento: responde 24 h, qualifica e agenda, e passa para a equipe quando precisa.
- Atendimento próximo e acompanhamento contínuo depois da entrega (Brasília-DF).'
  check (char_length(differentials) <= 2000);
