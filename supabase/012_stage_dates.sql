-- 012: the date of each stage a job reached (applied, interviewing, offer, rejected, withdrawn), set by the user.
alter table public.applications add column if not exists stage_dates jsonb not null default '{}'::jsonb;

-- Keep the applied dates already recorded, for jobs that really are past "Saved".
update public.applications
  set stage_dates = jsonb_build_object('applied', applied_on)
  where applied_on is not null and status <> 'saved' and stage_dates = '{}'::jsonb;

-- A job that is back at "Saved" has no applied date.
update public.applications set applied_on = null where status = 'saved';
