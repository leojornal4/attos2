-- =============================================================================
-- Attos Oficiais 2.0 — Fase 2: Capas, Tags de Atos, Busca Full-Text e Storage
-- =============================================================================

-- 1. Colunas adicionais em editions para capas, arquivo e categorias de atos
alter table public.editions
  add column if not exists cover_url text,
  add column if not exists file_name text,
  add column if not exists file_size_bytes bigint,
  add column if not exists act_tags text[] not null default '{}';

create index if not exists idx_editions_act_tags
  on public.editions using gin (act_tags);

-- 2. Tabela de páginas extraídas dos PDFs com busca Full-Text em Português
create table if not exists public.edition_pages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  edition_id uuid not null references public.editions (id) on delete cascade,
  page_number integer not null,
  content text not null,
  fts tsvector generated always as (
    to_tsvector('portuguese', coalesce(content, ''))
  ) stored,
  created_at timestamptz not null default now(),
  unique (edition_id, page_number)
);

create index if not exists idx_edition_pages_fts
  on public.edition_pages using gin (fts);

create index if not exists idx_edition_pages_edition
  on public.edition_pages (edition_id, page_number);

alter table public.edition_pages enable row level security;

create policy "edition_pages_public_read_published"
  on public.edition_pages for select
  using (
    exists (
      select 1
      from public.editions e
      where e.id = edition_pages.edition_id
        and e.status = 'published'
    )
  );

create policy "edition_pages_member_read_all"
  on public.edition_pages for select
  using (public.is_org_member(organization_id));

create policy "edition_pages_editor_write"
  on public.edition_pages for all
  using (public.has_org_role(organization_id, array['owner', 'admin', 'editor']))
  with check (public.has_org_role(organization_id, array['owner', 'admin', 'editor']));

-- 3. Trigger para criar perfil automaticamente ao cadastrar usuário no Supabase Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 4. Buckets do Supabase Storage (PDFs e Capas)
insert into storage.buckets (id, name, public)
values
  ('official-editions', 'official-editions', true),
  ('edition-covers', 'edition-covers', true)
on conflict (id) do nothing;

-- Políticas de Storage: leitura pública; escrita restrita a usuários autenticados
drop policy if exists "storage_editions_public_read" on storage.objects;
create policy "storage_editions_public_read"
  on storage.objects for select
  using (bucket_id in ('official-editions', 'edition-covers'));

drop policy if exists "storage_editions_auth_insert" on storage.objects;
create policy "storage_editions_auth_insert"
  on storage.objects for insert
  to authenticated
  with check (bucket_id in ('official-editions', 'edition-covers'));

drop policy if exists "storage_editions_auth_update" on storage.objects;
create policy "storage_editions_auth_update"
  on storage.objects for update
  to authenticated
  using (bucket_id in ('official-editions', 'edition-covers'));

-- 5. Organização inicial padrão (Prefeitura Municipal de Itaguaí)
insert into public.organizations (name, slug, type, city, state, active)
values ('Prefeitura Municipal de Itaguaí', 'prefeitura-itaguai', 'prefeitura', 'Itaguaí', 'RJ', true)
on conflict (slug) do nothing;
