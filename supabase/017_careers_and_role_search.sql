-- 017: careers-page scanning (with AI extraction) and the on-click role search.
-- Careers pages are catalog companies with ats = 'careers' (slug = the page link).
alter table public.catalog_companies add column if not exists page_hash text;
alter table public.catalog_companies add column if not exists needs_browser boolean not null default false;

-- Role searches: one row per search the user runs (results shown on Discover).
create table if not exists public.role_searches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null,
  location text,
  results jsonb not null default '[]'::jsonb,
  sources jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists role_searches_user on public.role_searches (user_id, created_at desc);
alter table public.role_searches enable row level security;
drop policy if exists "own role searches" on public.role_searches;
create policy "own role searches" on public.role_searches for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.role_searches to authenticated;
grant all on public.role_searches to service_role;
