-- =============================================================================
-- Attos Oficiais 2.0 — Migration Inicial Multi-Tenant com Row Level Security
-- =============================================================================

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. Organizações (Prefeituras, Câmaras, Autarquias, Conselhos)
-- -----------------------------------------------------------------------------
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

-- -----------------------------------------------------------------------------
-- 2. Perfis de Usuários (vinculados ao auth.users)
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  email text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 3. Vínculo Multi-Tenant (Perfis e Permissões por Organização)
-- -----------------------------------------------------------------------------
create table if not exists public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'viewer'
    check (role in ('owner', 'admin', 'editor', 'viewer')),
  created_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

-- -----------------------------------------------------------------------------
-- 4. Edições de Jornais Oficiais
-- -----------------------------------------------------------------------------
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
  file_hash text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, year, edition_number)
);

-- -----------------------------------------------------------------------------
-- 5. Documentos / Atos Oficiais
-- -----------------------------------------------------------------------------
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

-- -----------------------------------------------------------------------------
-- 6. Logs de Acesso e Pesquisa (Base para BI)
-- -----------------------------------------------------------------------------
create table if not exists public.access_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  edition_id uuid references public.editions (id) on delete set null,
  path text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.search_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  query text not null,
  results_count integer not null default 0,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Índices de Performance
-- -----------------------------------------------------------------------------
create index if not exists idx_org_members_user on public.organization_members (user_id);
create index if not exists idx_org_members_org on public.organization_members (organization_id);
create index if not exists idx_editions_org_status on public.editions (organization_id, status, published_at desc);
create index if not exists idx_documents_org_edition on public.documents (organization_id, edition_id);
create index if not exists idx_access_logs_org_date on public.access_logs (organization_id, created_at desc);
create index if not exists idx_search_logs_org_date on public.search_logs (organization_id, created_at desc);

-- -----------------------------------------------------------------------------
-- Funções Auxiliares de Autorização (RLS)
-- -----------------------------------------------------------------------------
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

-- -----------------------------------------------------------------------------
-- Ativação de Row Level Security (RLS)
-- -----------------------------------------------------------------------------
alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.organization_members enable row level security;
alter table public.editions enable row level security;
alter table public.documents enable row level security;
alter table public.access_logs enable row level security;
alter table public.search_logs enable row level security;

-- Organizations: leitura pública apenas para órgãos ativos; gestão restrita a owners/admins
create policy "organizations_public_read_active"
  on public.organizations for select
  using (active = true);

create policy "organizations_admin_update"
  on public.organizations for update
  using (public.has_org_role(id, array['owner', 'admin']));

-- Profiles: usuário lê e edita apenas seu próprio perfil
create policy "profiles_self_select"
  on public.profiles for select
  using (auth.uid() = id);

create policy "profiles_self_update"
  on public.profiles for update
  using (auth.uid() = id);

-- Organization Members: membros visualizam colegas da mesma organização; admins gerenciam
create policy "org_members_select_same_org"
  on public.organization_members for select
  using (public.is_org_member(organization_id));

create policy "org_members_manage_admin"
  on public.organization_members for all
  using (public.has_org_role(organization_id, array['owner', 'admin']))
  with check (public.has_org_role(organization_id, array['owner', 'admin']));

-- Editions: público lê somente edições PUBLICADAS; membros leem todas da sua organização
create policy "editions_public_read_published"
  on public.editions for select
  using (status = 'published');

create policy "editions_member_read_all"
  on public.editions for select
  using (public.is_org_member(organization_id));

create policy "editions_editor_write"
  on public.editions for insert
  with check (public.has_org_role(organization_id, array['owner', 'admin', 'editor']));

create policy "editions_editor_update"
  on public.editions for update
  using (public.has_org_role(organization_id, array['owner', 'admin', 'editor']));

create policy "editions_admin_delete"
  on public.editions for delete
  using (public.has_org_role(organization_id, array['owner', 'admin']));

-- Documents: público lê apenas documentos públicos de edições publicadas; proteção de não publicados
create policy "documents_public_read_published"
  on public.documents for select
  using (
    is_public = true
    and exists (
      select 1
      from public.editions e
      where e.id = documents.edition_id
        and e.status = 'published'
    )
  );

create policy "documents_member_read_all"
  on public.documents for select
  using (public.is_org_member(organization_id));

create policy "documents_editor_write"
  on public.documents for all
  using (public.has_org_role(organization_id, array['owner', 'admin', 'editor']))
  with check (public.has_org_role(organization_id, array['owner', 'admin', 'editor']));

-- Logs: leitura restrita aos membros da organização
create policy "access_logs_member_read"
  on public.access_logs for select
  using (public.is_org_member(organization_id));

create policy "search_logs_member_read"
  on public.search_logs for select
  using (public.is_org_member(organization_id));
