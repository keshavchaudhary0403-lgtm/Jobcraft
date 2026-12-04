-- 013: application helpers.
-- 1) Autofill: the user's application details (notice period, expected CTC, links...) and saved answers to common questions.
alter table public.profiles add column if not exists apply_info jsonb not null default '{}'::jsonb;
alter table public.profiles add column if not exists saved_answers jsonb not null default '[]'::jsonb;

-- 2) Closed listings: when Jobcraft last checked a job's listing, and when it found it closed.
alter table public.applications add column if not exists listing_checked_at timestamptz;
alter table public.applications add column if not exists listing_closed_at timestamptz;

-- 3) Company watchlist: companies the user follows (their public Greenhouse / Lever / Ashby job board)
create table if not exists public.watch_companies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  ats text not null check (ats in ('greenhouse', 'lever', 'ashby')),
  slug text not null,
  refreshed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, ats, slug)
);

-- ...and the open jobs found on those boards.
create table if not exists public.discovered_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  watch_id uuid not null references public.watch_companies(id) on delete cascade,
  company text not null,
  role text not null,
  location text,
  url text not null,
  ext_id text not null,
  description text,
  posted_at timestamptz,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  score int not null default 0,
  status text not null default 'new' check (status in ('new', 'saved', 'dismissed')),
  unique (watch_id, ext_id)
);
create index if not exists discovered_jobs_user on public.discovered_jobs (user_id, status, score desc);

alter table public.watch_companies enable row level security;
alter table public.discovered_jobs enable row level security;
drop policy if exists "own watch companies" on public.watch_companies;
create policy "own watch companies" on public.watch_companies for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "own discovered jobs" on public.discovered_jobs;
create policy "own discovered jobs" on public.discovered_jobs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.watch_companies to authenticated;
grant select, insert, update, delete on public.discovered_jobs to authenticated;
