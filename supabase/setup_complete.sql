-- =============================================================================
-- Attos Oficiais 2.0 — Script Completo e Idempotente para Supabase SQL Editor
-- Cole e execute uma única vez em:
-- https://supabase.com/dashboard/project/qqitgekmopsfxwalkojr/sql/new
-- =============================================================================

create extension if not exists "pgcrypto";

-- 1. Organizações (Multi-Tenant)
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  cnpj text unique,
  type text not null default 'prefeitura'
    check (type in ('prefeitura', 'camara', 'autarquia', 'conselho', 'outro')),
  city text,
  state char(2),
  logo_url text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Perfis de Usuários
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  email text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Vínculo Multi-Tenant (RBAC)
create table if not exists public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'viewer'
    check (role in ('owner', 'admin', 'editor', 'viewer')),
  created_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

-- 4. Edições de Jornais Oficiais
create table if not exists public.editions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  edition_number text not null,
  year integer not null,
  title text not null,
  summary text,
  status text not null default 'draft'
    check (status in ('draft', 'scheduled', 'published', 'archived')),
  published_at timestamptz,
  page_count integer,
  storage_path text,
  cover_url text,
  file_name text,
  file_size_bytes bigint,
  act_tags text[] not null default '{}',
  file_hash text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, year, edition_number)
);

-- 5. Páginas Extraídas dos PDFs (Busca Full-Text em Português)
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

-- 6. Documentos / Atos Oficiais
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  edition_id uuid references public.editions (id) on delete set null,
  title text not null,
  category text not null,
  act_number text,
  storage_path text,
  file_size_bytes bigint,
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 7. Logs de Acesso e Pesquisa (BI Completo com IP, Região e Dispositivo)
create table if not exists public.access_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  edition_id uuid references public.editions (id) on delete set null,
  edition_title text,
  edition_number text,
  path text not null,
  ip_address text,
  country text,
  region text,
  city text,
  latitude double precision,
  longitude double precision,
  user_agent text,
  device_type text,
  browser text,
  os text,
  language text,
  screen_resolution text,
  timezone text,
  referrer text,
  created_at timestamptz not null default now()
);

create table if not exists public.search_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  edition_id uuid references public.editions (id) on delete set null,
  query text not null,
  category text,
  results_count integer not null default 0,
  ip_address text,
  country text,
  region text,
  city text,
  latitude double precision,
  longitude double precision,
  user_agent text,
  device_type text,
  browser text,
  os text,
  language text,
  screen_resolution text,
  timezone text,
  referrer text,
  created_at timestamptz not null default now()
);

-- Índices
create index if not exists idx_org_members_user on public.organization_members (user_id);
create index if not exists idx_org_members_org on public.organization_members (organization_id);
create index if not exists idx_editions_org_status on public.editions (organization_id, status, published_at desc);
create index if not exists idx_editions_act_tags on public.editions using gin (act_tags);
create index if not exists idx_edition_pages_fts on public.edition_pages using gin (fts);
create index if not exists idx_edition_pages_edition on public.edition_pages (edition_id, page_number);
create index if not exists idx_documents_org_edition on public.documents (organization_id, edition_id);

-- Funções RLS
create or replace function public.is_org_member(target_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_members om
    where om.organization_id = target_org_id
      and om.user_id = auth.uid()
  );
$$;

create or replace function public.has_org_role(target_org_id uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_members om
    where om.organization_id = target_org_id
      and om.user_id = auth.uid()
      and om.role = any (allowed_roles)
  );
$$;

-- Trigger de perfil automático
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

-- Ativação de RLS
alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.organization_members enable row level security;
alter table public.editions enable row level security;
alter table public.edition_pages enable row level security;
alter table public.documents enable row level security;
alter table public.access_logs enable row level security;
alter table public.search_logs enable row level security;

-- Políticas RLS (idempotentes)
drop policy if exists "organizations_public_read_active" on public.organizations;
create policy "organizations_public_read_active"
  on public.organizations for select using (active = true);

drop policy if exists "organizations_admin_update" on public.organizations;
create policy "organizations_admin_update"
  on public.organizations for update using (public.has_org_role(id, array['owner', 'admin']));

drop policy if exists "profiles_self_select" on public.profiles;
create policy "profiles_self_select"
  on public.profiles for select using (auth.uid() = id);

drop policy if exists "profiles_self_update" on public.profiles;
create policy "profiles_self_update"
  on public.profiles for update using (auth.uid() = id);

drop policy if exists "org_members_select_same_org" on public.organization_members;
create policy "org_members_select_same_org"
  on public.organization_members for select using (public.is_org_member(organization_id));

drop policy if exists "org_members_manage_admin" on public.organization_members;
create policy "org_members_manage_admin"
  on public.organization_members for all
  using (public.has_org_role(organization_id, array['owner', 'admin']))
  with check (public.has_org_role(organization_id, array['owner', 'admin']));

drop policy if exists "editions_public_read_published" on public.editions;
create policy "editions_public_read_published"
  on public.editions for select using (status = 'published');

drop policy if exists "editions_member_read_all" on public.editions;
create policy "editions_member_read_all"
  on public.editions for select using (public.is_org_member(organization_id));

drop policy if exists "editions_editor_write" on public.editions;
create policy "editions_editor_write"
  on public.editions for insert
  with check (public.has_org_role(organization_id, array['owner', 'admin', 'editor']));

drop policy if exists "editions_editor_update" on public.editions;
create policy "editions_editor_update"
  on public.editions for update
  using (public.has_org_role(organization_id, array['owner', 'admin', 'editor']));

drop policy if exists "editions_admin_delete" on public.editions;
create policy "editions_admin_delete"
  on public.editions for delete
  using (public.has_org_role(organization_id, array['owner', 'admin']));

drop policy if exists "edition_pages_public_read_published" on public.edition_pages;
create policy "edition_pages_public_read_published"
  on public.edition_pages for select
  using (
    exists (
      select 1 from public.editions e
      where e.id = edition_pages.edition_id and e.status = 'published'
    )
  );

drop policy if exists "edition_pages_member_read_all" on public.edition_pages;
create policy "edition_pages_member_read_all"
  on public.edition_pages for select using (public.is_org_member(organization_id));

drop policy if exists "edition_pages_editor_write" on public.edition_pages;
create policy "edition_pages_editor_write"
  on public.edition_pages for all
  using (public.has_org_role(organization_id, array['owner', 'admin', 'editor']))
  with check (public.has_org_role(organization_id, array['owner', 'admin', 'editor']));

drop policy if exists "documents_public_read_published" on public.documents;
create policy "documents_public_read_published"
  on public.documents for select
  using (
    is_public = true
    and exists (
      select 1 from public.editions e
      where e.id = documents.edition_id and e.status = 'published'
    )
  );

drop policy if exists "documents_member_read_all" on public.documents;
create policy "documents_member_read_all"
  on public.documents for select using (public.is_org_member(organization_id));

drop policy if exists "documents_editor_write" on public.documents;
create policy "documents_editor_write"
  on public.documents for all
  using (public.has_org_role(organization_id, array['owner', 'admin', 'editor']))
  with check (public.has_org_role(organization_id, array['owner', 'admin', 'editor']));

drop policy if exists "access_logs_member_read" on public.access_logs;
create policy "access_logs_member_read"
  on public.access_logs for select using (public.is_org_member(organization_id));

drop policy if exists "search_logs_member_read" on public.search_logs;
create policy "search_logs_member_read"
  on public.search_logs for select using (public.is_org_member(organization_id));

-- Storage Buckets (PDFs e Capas)
insert into storage.buckets (id, name, public)
values
  ('official-editions', 'official-editions', true),
  ('edition-covers', 'edition-covers', true)
on conflict (id) do nothing;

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

-- Organização inicial
insert into public.organizations (name, slug, type, city, state, active)
values ('Prefeitura Municipal de Itaguaí', 'prefeitura-itaguai', 'prefeitura', 'Itaguaí', 'RJ', true)
on conflict (slug) do nothing;
