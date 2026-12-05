-- 018: AI that runs without a person (reading company careers pages for Discover).
-- 1) Its cost is recorded with no user, so it shows in Admin spending and counts toward the total budget.
alter table public.usage_events alter column user_id drop not null;
-- 2) Admin switch: let Jobcraft use AI to read careers pages (on by default).
alter table public.app_settings add column if not exists careers_ai boolean not null default true;
