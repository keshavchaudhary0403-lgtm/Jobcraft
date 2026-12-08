-- 021: users can't pick their own AI model or voice engine - only the admin can (they were left out of the guard in 010).
create or replace function public.protect_profile_columns()
returns trigger language plpgsql as $$
begin
  if auth.role() = 'authenticated' then
    new.is_admin          := old.is_admin;
    new.is_active         := old.is_active;
    new.phone             := old.phone;
    new.email             := old.email;
    new.monthly_limit_inr := old.monthly_limit_inr;
    new.ai_mode           := old.ai_mode;
    new.is_demo           := old.is_demo;
    new.voice_enabled     := old.voice_enabled;
    new.feature_limits    := old.feature_limits;
    new.ai_model          := old.ai_model;
    new.voice_engine      := old.voice_engine;
  end if;
  new.updated_at := now();
  return new;
end $$;
