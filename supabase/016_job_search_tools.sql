-- 016: cover letter, referral finder and company brief per job; career map per user.
alter table public.applications add column if not exists cover_letter jsonb;
alter table public.applications add column if not exists referral jsonb;
alter table public.applications add column if not exists company_brief jsonb;
alter table public.profiles add column if not exists career_map jsonb;
