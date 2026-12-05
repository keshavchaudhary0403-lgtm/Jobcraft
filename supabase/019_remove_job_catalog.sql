-- 019: remove the old Discover crawler and company watchlist (Discover now opens searches on the job sites instead).
-- Deletes their data for good: 69 catalog companies and ~7,300 crawled jobs (none were saved), and the empty watchlist.
-- Jobs you saved to Jobcraft live in public.applications and are NOT touched. Role search (role_searches) stays.
drop table if exists public.catalog_job_state;
drop table if exists public.catalog_jobs;
drop table if exists public.catalog_companies;
drop table if exists public.discovered_jobs;
drop table if exists public.watch_companies;
alter table public.app_settings drop column if exists careers_ai;
-- Every AI cost belongs to a person again (only the crawler logged costs without one).
delete from public.usage_events where user_id is null;
alter table public.usage_events alter column user_id set not null;
