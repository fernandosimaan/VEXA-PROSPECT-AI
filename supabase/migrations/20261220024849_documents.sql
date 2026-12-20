-- Arquivos (contratos, propostas, notas…): bucket privado; upload/download só por links assinados emitidos pelo servidor.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vpa-files', 'vpa-files', false, 20971520, array[
  'application/pdf',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.oasis.opendocument.text', 'application/vnd.oasis.opendocument.spreadsheet',
  'text/plain', 'text/csv', 'image/png', 'image/jpeg', 'image/webp', 'application/zip'
])
on conflict (id) do nothing;
-- sem políticas em storage.objects para usuários: ninguém acessa o bucket direto, só o servidor (service_role)

create table public.documents (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(name) between 1 and 200),
  storage_path  text not null unique check (char_length(storage_path) <= 300),
  size_bytes    bigint not null check (size_bytes between 1 and 20971520),
  mime_type     text not null check (char_length(mime_type) <= 120),
  category      text not null default 'outro' check (category in ('contrato', 'proposta', 'nota_fiscal', 'documento', 'imagem', 'outro')),
  company_id    uuid references public.companies (id) on delete set null,
  notes         text check (char_length(notes) <= 500),
  uploaded      boolean not null default false,
  uploaded_by   uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now()
);
create index documents_company_idx on public.documents (company_id);
create index documents_created_idx on public.documents (created_at desc);

alter table public.documents enable row level security;
create policy documents_select on public.documents for select to authenticated using ((select private.is_active_user()) and uploaded);
grant select on public.documents to authenticated;
grant select, insert, update, delete on public.documents to service_role;
revoke all on public.documents from anon;
