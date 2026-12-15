-- =============================================================================
-- Attos Oficiais 2.0 — Fase 2: Telemetria Avançada de BI (IP, Região, Dispositivo)
-- =============================================================================

alter table public.search_logs
  add column if not exists category text,
  add column if not exists edition_id uuid references public.editions (id) on delete set null,
  add column if not exists ip_address text,
  add column if not exists country text,
  add column if not exists region text,
  add column if not exists city text,
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists user_agent text,
  add column if not exists device_type text,
  add column if not exists browser text,
  add column if not exists os text,
  add column if not exists language text,
  add column if not exists screen_resolution text,
  add column if not exists timezone text,
  add column if not exists referrer text;

alter table public.access_logs
  add column if not exists edition_title text,
  add column if not exists edition_number text,
  add column if not exists ip_address text,
  add column if not exists country text,
  add column if not exists region text,
  add column if not exists city text,
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists user_agent text,
  add column if not exists device_type text,
  add column if not exists browser text,
  add column if not exists os text,
  add column if not exists language text,
  add column if not exists screen_resolution text,
  add column if not exists timezone text,
  add column if not exists referrer text;

create index if not exists idx_search_logs_region on public.search_logs (region, city);
create index if not exists idx_search_logs_query on public.search_logs (query);
create index if not exists idx_access_logs_edition on public.access_logs (edition_id, created_at desc);
create index if not exists idx_access_logs_region on public.access_logs (region, city);
