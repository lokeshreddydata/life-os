-- LIFEOS migration 0300: health, sleep, hydration, nutrition, workouts, mood
-- and discipline tracking. `log_date` is the user's local calendar date,
-- computed by the client from the profile timezone, so daily aggregation does
-- not depend on the server's timezone.

-- ---------------------------------------------------------------------------
-- health_metrics: append-only measurement history (no UPDATE policy).
-- ---------------------------------------------------------------------------
create table public.health_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  metric_type text not null check (metric_type in (
    'weight_kg', 'height_cm', 'body_fat_pct',
    'waist_cm', 'chest_cm', 'hips_cm', 'arm_cm', 'thigh_cm', 'neck_cm',
    'steps', 'distance_m', 'exercise_minutes', 'active_energy_kcal',
    'resting_heart_rate_bpm', 'blood_pressure_mmhg', 'blood_glucose_mgdl',
    'spo2_pct', 'body_temp_c', 'custom'
  )),
  value numeric(12, 3) not null,
  -- Second value for paired readings, e.g. diastolic blood pressure.
  value_secondary numeric(12, 3),
  custom_label text check (custom_label is null or char_length(custom_label) between 1 and 60),
  unit text check (unit is null or char_length(unit) <= 20),
  measured_at timestamptz not null default now(),
  log_date date not null,
  source text not null default 'manual' check (source in ('manual', 'health_connect', 'import')),
  is_estimated boolean not null default false,
  external_id text check (external_id is null or char_length(external_id) <= 200),
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (metric_type <> 'custom' or custom_label is not null),
  check (metric_type <> 'blood_pressure_mmhg' or value_secondary is not null),
  -- Plausibility ranges. Values outside these are almost certainly input errors.
  check (case metric_type
    when 'weight_kg' then value between 20 and 400
    when 'height_cm' then value between 50 and 272
    when 'body_fat_pct' then value between 2 and 75
    when 'steps' then value between 0 and 200000 and value = trunc(value)
    when 'distance_m' then value between 0 and 500000
    when 'exercise_minutes' then value between 0 and 1440
    when 'active_energy_kcal' then value between 0 and 20000
    when 'resting_heart_rate_bpm' then value between 20 and 250
    when 'blood_pressure_mmhg' then value between 50 and 300 and value_secondary between 20 and 200
    when 'blood_glucose_mgdl' then value between 10 and 1000
    when 'spo2_pct' then value between 50 and 100
    when 'body_temp_c' then value between 30 and 45
    when 'custom' then true
    else value between 1 and 400 -- body circumferences in cm
  end)
);
create index health_metrics_user_type_time_idx on public.health_metrics (user_id, metric_type, measured_at desc);
create index health_metrics_user_date_idx on public.health_metrics (user_id, log_date);
create unique index health_metrics_external_uidx on public.health_metrics (user_id, source, external_id)
  where external_id is not null;
create trigger health_metrics_updated_at before update on public.health_metrics
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- sleep_logs: duration is derived from the timestamps, so entries that cross
-- midnight are handled naturally. sleep_date = local date the user woke up.
-- ---------------------------------------------------------------------------
create table public.sleep_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  bedtime timestamptz not null,
  wake_time timestamptz not null,
  duration_minutes integer generated always as ((extract(epoch from (wake_time - bedtime)) / 60)::integer) stored,
  sleep_date date not null,
  quality smallint check (quality is null or quality between 1 and 5),
  is_nap boolean not null default false,
  notes text check (notes is null or char_length(notes) <= 1000),
  source text not null default 'manual' check (source in ('manual', 'health_connect', 'import')),
  external_id text check (external_id is null or char_length(external_id) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (wake_time > bedtime),
  check (wake_time - bedtime <= interval '20 hours')
);
create index sleep_logs_user_date_idx on public.sleep_logs (user_id, sleep_date desc);
create unique index sleep_logs_external_uidx on public.sleep_logs (user_id, source, external_id)
  where external_id is not null;
create trigger sleep_logs_updated_at before update on public.sleep_logs
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- water_logs
-- ---------------------------------------------------------------------------
create table public.water_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  amount_ml integer not null check (amount_ml between 1 and 5000),
  logged_at timestamptz not null default now(),
  log_date date not null,
  source text not null default 'manual' check (source in ('manual', 'health_connect', 'import')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index water_logs_user_date_idx on public.water_logs (user_id, log_date);
create trigger water_logs_updated_at before update on public.water_logs
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- meal_logs: nutrition values are flagged as estimated by default.
-- ---------------------------------------------------------------------------
create table public.meal_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  meal_type text not null check (meal_type in ('breakfast', 'lunch', 'dinner', 'snack')),
  description text not null check (char_length(btrim(description)) between 1 and 500),
  calories integer check (calories is null or calories between 0 and 10000),
  protein_g numeric(7, 2) check (protein_g is null or protein_g between 0 and 1000),
  carbs_g numeric(7, 2) check (carbs_g is null or carbs_g between 0 and 2000),
  fat_g numeric(7, 2) check (fat_g is null or fat_g between 0 and 1000),
  is_estimated boolean not null default true,
  logged_at timestamptz not null default now(),
  log_date date not null,
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index meal_logs_user_date_idx on public.meal_logs (user_id, log_date);
create trigger meal_logs_updated_at before update on public.meal_logs
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- workout_logs
-- ---------------------------------------------------------------------------
create table public.workout_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  workout_type text not null check (char_length(btrim(workout_type)) between 1 and 60),
  duration_minutes integer not null check (duration_minutes between 1 and 1440),
  intensity text check (intensity is null or intensity in ('low', 'moderate', 'high')),
  calories_kcal integer check (calories_kcal is null or calories_kcal between 0 and 10000),
  distance_m numeric(9, 1) check (distance_m is null or distance_m between 0 and 500000),
  started_at timestamptz not null default now(),
  log_date date not null,
  is_estimated boolean not null default false,
  source text not null default 'manual' check (source in ('manual', 'health_connect', 'import')),
  external_id text check (external_id is null or char_length(external_id) <= 200),
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index workout_logs_user_date_idx on public.workout_logs (user_id, log_date);
create unique index workout_logs_external_uidx on public.workout_logs (user_id, source, external_id)
  where external_id is not null;
create trigger workout_logs_updated_at before update on public.workout_logs
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- mood_logs: one check-in per local day (1-5 scales).
-- ---------------------------------------------------------------------------
create table public.mood_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  log_date date not null,
  mood smallint not null check (mood between 1 and 5),
  stress smallint check (stress is null or stress between 1 and 5),
  energy smallint check (energy is null or energy between 1 and 5),
  meditation_minutes integer check (meditation_minutes is null or meditation_minutes between 0 and 1440),
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, log_date)
);
create trigger mood_logs_updated_at before update on public.mood_logs
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- discipline: user-configured trackers (alcohol, smoking, screen time, ...)
-- and their logs. Relapses are recorded without judgement.
-- ---------------------------------------------------------------------------
create table public.discipline_trackers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  category text not null check (category in (
    'alcohol', 'smoking', 'cannabis', 'screen_time', 'unwanted_habit', 'personal_challenge', 'other'
  )),
  unit text not null default 'times' check (char_length(unit) between 1 and 30),
  goal_mode text not null default 'reduce' check (goal_mode in ('reduce', 'abstain', 'track')),
  daily_limit numeric(8, 2) check (daily_limit is null or daily_limit >= 0),
  started_on date not null default current_date,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create unique index discipline_trackers_user_name_uidx on public.discipline_trackers (user_id, lower(btrim(name)));
create trigger discipline_trackers_updated_at before update on public.discipline_trackers
  for each row execute function public.set_updated_at();

create table public.discipline_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  tracker_id uuid not null,
  log_date date not null,
  quantity numeric(8, 2) not null default 0 check (quantity >= 0 and quantity <= 10000),
  is_relapse boolean not null default false,
  context_note text check (context_note is null or char_length(context_note) <= 1000),
  logged_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (tracker_id, user_id) references public.discipline_trackers (id, user_id) on delete cascade
);
create index discipline_logs_user_date_idx on public.discipline_logs (user_id, log_date);
create index discipline_logs_tracker_idx on public.discipline_logs (tracker_id, log_date);
create trigger discipline_logs_updated_at before update on public.discipline_logs
  for each row execute function public.set_updated_at();
