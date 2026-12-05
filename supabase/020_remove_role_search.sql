-- 020: remove "Search the web" (on-click AI role search) from Discover - the free Find jobs launcher covers it.
-- Deletes the saved web searches for good. Saved jobs (public.applications) and past AI spend are NOT touched.
drop table if exists public.role_searches;
