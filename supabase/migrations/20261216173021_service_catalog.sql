-- Vexa Prospect AI — 007 Catálogo: campos extras de serviços e soluções integradas (pacotes).

alter table public.services
  add column deliverables     text,
  add column commercial_model text;

create table public.service_bundles (
  id                uuid primary key default gen_random_uuid(),
  name              text not null unique,
  description       text,
  when_to_recommend text,
  active            boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
comment on table public.service_bundles is 'Soluções integradas: combinações de serviços recomendadas em conjunto.';
create trigger service_bundles_updated_at before update on public.service_bundles
  for each row execute function public.set_updated_at();

create table public.service_bundle_items (
  bundle_id  uuid not null references public.service_bundles (id) on delete cascade,
  service_id uuid not null references public.services (id) on delete restrict,
  primary key (bundle_id, service_id)
);
create index service_bundle_items_service_idx on public.service_bundle_items (service_id);

-- RLS: leitura para usuários ativos; escrita só admin (igual a services)
alter table public.service_bundles enable row level security;
alter table public.service_bundle_items enable row level security;

do $$
declare t text;
begin
  foreach t in array array['service_bundles', 'service_bundle_items'] loop
    execute format('create policy %I on public.%I for select to authenticated using ((select private.is_active_user()))', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select private.is_admin()))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select private.is_admin()))', t || '_delete', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated, service_role', t);
  end loop;
end $$;
