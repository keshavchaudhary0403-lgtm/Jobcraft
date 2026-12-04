-- 014: let signed-in users use the watchlist tables from 013 (row level security still limits them to their own rows).
grant select, insert, update, delete on public.watch_companies to authenticated;
grant select, insert, update, delete on public.discovered_jobs to authenticated;
