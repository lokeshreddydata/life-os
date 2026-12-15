-- LIFEOS migration 0400: journals, health records (private storage),
-- medications, reminders, daily summaries, AI and integrations.

create table public.journals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  entry_date date not null,
  kind text not null default 'journal' check (kind in ('journal', 'gratitude')),
  title text check (title is null or char_length(title) <= 160),
  body text not null check (char_length(btrim(body)) between 1 and 20000),
  mood smallint check (mood is null or mood between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index journals_user_date_idx on public.journals (user_id, entry_date desc);
create trigger journals_updated_at before update on public.journals
  for each row execute function public.set_updated_at();

-- Files live in the private `health-records` storage bucket under
-- "<user_id>/<uuid>-<filename>". Only metadata is stored here.
create table public.health_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  category text not null check (category in ('blood_test', 'medical_report', 'prescription', 'scan', 'other')),
  record_date date,
  storage_path text not null unique check (char_length(storage_path) <= 500),
  file_name text not null check (char_length(file_name) between 1 and 255),
  mime_type text not null check (mime_type in (
    'application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'text/plain'
  )),
  size_bytes bigint not null check (size_bytes between 1 and 26214400),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  notes text check (notes is null or char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- The object must sit in the owner's folder.
  check (split_part(storage_path, '/', 1) = user_id::text)
);
create index health_records_user_date_idx on public.health_records (user_id, record_date desc);
create index health_records_search_idx on public.health_records
  using gin (to_tsvector('simple', title || ' ' || coalesce(notes, '') || ' ' || file_name));
create trigger health_records_updated_at before update on public.health_records
  for each row execute function public.set_updated_at();

-- A personal record of medications the user already takes. LIFEOS never
-- prescribes or changes treatment.
create table public.medications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  dosage text check (dosage is null or char_length(dosage) <= 120),
  schedule text check (schedule is null or char_length(schedule) <= 200),
  prescribed_by text check (prescribed_by is null or char_length(prescribed_by) <= 120),
  start_date date,
  end_date date,
  is_active boolean not null default true,
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);
create index medications_user_idx on public.medications (user_id, is_active);
create trigger medications_updated_at before update on public.medications
  for each row execute function public.set_updated_at();

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  reminder_type text not null check (reminder_type in (
    'morning_routine', 'water', 'exercise', 'meal', 'evening_habits', 'sleep', 'daily_review', 'habit', 'custom'
  )),
  habit_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  time_of_day time not null,
  days_of_week smallint[] not null default '{1,2,3,4,5,6,7}',
  -- For repeating reminders such as water: repeat every N minutes until end_time.
  repeat_every_minutes smallint check (repeat_every_minutes is null or repeat_every_minutes between 15 and 720),
  end_time time,
  is_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (habit_id, user_id) references public.habits (id, user_id) on delete cascade,
  check (cardinality(days_of_week) between 1 and 7 and days_of_week <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]),
  check (reminder_type <> 'habit' or habit_id is not null)
);
create index reminders_user_idx on public.reminders (user_id, is_enabled);
create trigger reminders_updated_at before update on public.reminders
  for each row execute function public.set_updated_at();

-- Snapshot of each day's computed score, for analytics and AI context.
create table public.daily_summaries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  summary_date date not null,
  score smallint check (score is null or score between 0 and 100),
  score_breakdown jsonb not null default '{}'::jsonb,
  habit_completion_pct numeric(5, 2) check (habit_completion_pct is null or habit_completion_pct between 0 and 100),
  water_ml integer,
  sleep_minutes integer,
  steps integer,
  exercise_minutes integer,
  mood smallint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, summary_date)
);
create trigger daily_summaries_updated_at before update on public.daily_summaries
  for each row execute function public.set_updated_at();

create table public.ai_insights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  insight_type text not null check (insight_type in (
    'daily_briefing', 'weekly_summary', 'monthly_report', 'habit_patterns', 'sleep_trends',
    'activity_trends', 'nutrition', 'goal_recommendations', 'suggestion'
  )),
  period_start date,
  period_end date,
  content jsonb not null,
  model text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ai_insights_user_type_idx on public.ai_insights (user_id, insight_type, created_at desc);
create trigger ai_insights_updated_at before update on public.ai_insights
  for each row execute function public.set_updated_at();

create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text check (title is null or char_length(title) <= 160),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index ai_conversations_user_idx on public.ai_conversations (user_id, updated_at desc);
create trigger ai_conversations_updated_at before update on public.ai_conversations
  for each row execute function public.set_updated_at();

create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  conversation_id uuid not null,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 20000),
  structured jsonb,
  model text,
  tokens_in integer,
  tokens_out integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (conversation_id, user_id) references public.ai_conversations (id, user_id) on delete cascade
);
create index ai_messages_conversation_idx on public.ai_messages (conversation_id, created_at);
-- Used by the AI rate limiter.
create index ai_messages_user_time_idx on public.ai_messages (user_id, created_at desc);
create trigger ai_messages_updated_at before update on public.ai_messages
  for each row execute function public.set_updated_at();

create table public.user_integrations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null check (provider in ('health_connect')),
  status text not null default 'disconnected' check (status in ('connected', 'disconnected', 'error')),
  scopes text[] not null default '{}',
  consent_granted_at timestamptz,
  last_synced_at timestamptz,
  last_error text check (last_error is null or char_length(last_error) <= 1000),
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, provider),
  check (status <> 'connected' or consent_granted_at is not null)
);
create trigger user_integrations_updated_at before update on public.user_integrations
  for each row execute function public.set_updated_at();
