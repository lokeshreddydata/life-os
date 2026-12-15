-- LIFEOS migration 0100: foundation helpers, profiles and notification preferences.
-- Every user-owned table references auth.users with ON DELETE CASCADE so that
-- account deletion removes all personal data.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Validates an IANA timezone name (e.g. 'Asia/Kolkata'). Used by a trigger
-- rather than a CHECK because pg_timezone_names is not immutable.
create or replace function public.is_valid_timezone(tz text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from pg_catalog.pg_timezone_names where name = tz);
$$;

-- ---------------------------------------------------------------------------
-- profiles: one row per auth user, created automatically on sign-up.
-- Targets are nullable on purpose: an unset target means "not configured",
-- and the daily score skips that metric instead of scoring it as zero.
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or char_length(btrim(display_name)) between 1 and 80),
  date_of_birth date check (date_of_birth is null or date_of_birth between date '1900-01-01' and date '2100-01-01'),
  height_cm numeric(5, 1) check (height_cm is null or height_cm between 50 and 272),
  unit_system text not null default 'metric' check (unit_system in ('metric', 'imperial')),
  timezone text not null default 'UTC',
  theme text not null default 'system' check (theme in ('system', 'light', 'dark')),

  water_target_ml integer check (water_target_ml is null or water_target_ml between 250 and 10000),
  sleep_target_minutes integer check (sleep_target_minutes is null or sleep_target_minutes between 180 and 900),
  step_target integer check (step_target is null or step_target between 100 and 100000),
  exercise_target_minutes integer check (exercise_target_minutes is null or exercise_target_minutes between 5 and 600),
  calorie_target integer check (calorie_target is null or calorie_target between 500 and 10000),
  protein_target_g integer check (protein_target_g is null or protein_target_g between 1 and 1000),
  carbs_target_g integer check (carbs_target_g is null or carbs_target_g between 1 and 2000),
  fat_target_g integer check (fat_target_g is null or fat_target_g between 1 and 1000),
  fitness_goals text[] not null default '{}' check (cardinality(fitness_goals) <= 20),

  -- Daily LIFEOS score weights (points). Validated by validate_profile().
  score_weights jsonb not null default
    '{"habits":30,"activity":20,"sleep":20,"nutrition":15,"mental":10,"personal":5}'::jsonb,

  -- Privacy and consent. AI features are opt-in.
  ai_enabled boolean not null default false,
  ai_include_journal boolean not null default false,
  ai_include_health_records boolean not null default false,

  onboarding_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is 'User profile, preferences, targets and privacy settings.';

create or replace function public.validate_profile()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  k text;
  allowed text[] := array['habits', 'activity', 'sleep', 'nutrition', 'mental', 'personal'];
  total numeric := 0;
begin
  if not public.is_valid_timezone(new.timezone) then
    raise exception 'Invalid timezone: %', new.timezone using errcode = '22023';
  end if;

  if jsonb_typeof(new.score_weights) <> 'object' then
    raise exception 'score_weights must be an object' using errcode = '22023';
  end if;
  for k in select jsonb_object_keys(new.score_weights) loop
    if not (k = any (allowed)) then
      raise exception 'Unknown score weight: %', k using errcode = '22023';
    end if;
    if jsonb_typeof(new.score_weights -> k) <> 'number'
       or (new.score_weights ->> k)::numeric < 0
       or (new.score_weights ->> k)::numeric > 100 then
      raise exception 'Score weight % must be a number between 0 and 100', k using errcode = '22023';
    end if;
    total := total + (new.score_weights ->> k)::numeric;
  end loop;
  if total <= 0 then
    raise exception 'At least one score weight must be positive' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger profiles_validate before insert or update on public.profiles
  for each row execute function public.validate_profile();
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- notification_preferences: one row per user.
-- ---------------------------------------------------------------------------
create table public.notification_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  push_enabled boolean not null default false,
  email_enabled boolean not null default false,
  quiet_hours_start time,
  quiet_hours_end time,
  max_per_day smallint not null default 6 check (max_per_day between 0 and 48),
  expo_push_token text check (expo_push_token is null or char_length(expo_push_token) <= 255),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger notification_preferences_updated_at before update on public.notification_preferences
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Create the profile and notification preferences when a user signs up.
-- The display name may be passed as user metadata ("display_name").
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  name text := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), '');
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(name, 80))
  on conflict (id) do nothing;

  insert into public.notification_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
