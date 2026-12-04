-- 015: Jobcraft's shared company catalog, crawled daily (see /api/cron/crawl), shown to everyone on Discover.
create table if not exists public.catalog_companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  ats text not null,
  slug text not null,
  grp text not null default 'india',
  active boolean not null default true,
  crawled_at timestamptz,
  last_error text,
  job_count int not null default 0,
  created_at timestamptz not null default now(),
  unique (ats, slug)
);

create table if not exists public.catalog_jobs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.catalog_companies(id) on delete cascade,
  company text not null,
  role text not null,
  location text,
  url text not null,
  ext_id text not null,
  team text,
  posted_at timestamptz,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  near_india boolean not null default false,
  unique (company_id, ext_id)
);
create index if not exists catalog_jobs_near on public.catalog_jobs (near_india, last_seen desc);

-- each user's saved / hidden catalog jobs
create table if not exists public.catalog_job_state (
  user_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid not null references public.catalog_jobs(id) on delete cascade,
  status text not null check (status in ('saved', 'dismissed')),
  updated_at timestamptz not null default now(),
  primary key (user_id, job_id)
);

alter table public.catalog_companies enable row level security;
alter table public.catalog_jobs enable row level security;
alter table public.catalog_job_state enable row level security;
drop policy if exists "catalog companies readable" on public.catalog_companies;
create policy "catalog companies readable" on public.catalog_companies for select to authenticated using (true);
drop policy if exists "catalog jobs readable" on public.catalog_jobs;
create policy "catalog jobs readable" on public.catalog_jobs for select to authenticated using (true);
drop policy if exists "own catalog job state" on public.catalog_job_state;
create policy "own catalog job state" on public.catalog_job_state for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- signed-in users read the catalog; only the server (service role) writes it
grant select on public.catalog_companies, public.catalog_jobs to authenticated;
grant select, insert, update, delete on public.catalog_job_state to authenticated;
grant all on public.catalog_companies, public.catalog_jobs, public.catalog_job_state to service_role;
grant all on public.watch_companies, public.discovered_jobs to service_role;

-- followed companies can now be on more job-board systems
alter table public.watch_companies drop constraint if exists watch_companies_ats_check;
alter table public.watch_companies add constraint watch_companies_ats_check
  check (ats in ('greenhouse', 'lever', 'ashby', 'workday', 'smartrecruiters', 'workable', 'recruitee', 'careers'));
