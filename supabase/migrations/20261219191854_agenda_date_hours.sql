-- Horários especiais por data: quando uma data tem faixas aqui, elas substituem as faixas semanais daquele dia.
create table public.agenda_date_hours (
  id          uuid primary key default gen_random_uuid(),
  day         date not null,
  start_time  time not null,
  end_time    time not null,
  created_by  uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  check (end_time > start_time),
  unique (day, start_time)
);
create index agenda_date_hours_day_idx on public.agenda_date_hours (day);

alter table public.agenda_date_hours enable row level security;
create policy agenda_date_hours_select on public.agenda_date_hours for select to authenticated using ((select private.is_active_user()));
create policy agenda_date_hours_insert on public.agenda_date_hours for insert to authenticated
  with check ((select private.is_active_user()) and created_by = (select auth.uid()));
create policy agenda_date_hours_delete on public.agenda_date_hours for delete to authenticated using ((select private.is_active_user()));

-- faixas semanais: troca completa de um dia pela tela (apaga e recria) continua só para admin
grant select, insert, delete on public.agenda_date_hours to authenticated;
grant select, insert, update, delete on public.agenda_date_hours to service_role;
revoke all on public.agenda_date_hours from anon;
