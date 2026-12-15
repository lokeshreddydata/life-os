-- LIFEOS migration 0200: goals, daily tasks, habits and habit logs.
-- Child tables use composite foreign keys (parent_id, user_id) so a row can
-- never point at another user's parent row, even if RLS were misconfigured.

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  description text check (description is null or char_length(description) <= 2000),
  timeframe text not null check (timeframe in ('daily', 'weekly', 'monthly', 'long_term')),
  status text not null default 'active' check (status in ('active', 'completed', 'paused', 'abandoned')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  start_date date not null default current_date,
  target_date date,
  progress_pct smallint not null default 0 check (progress_pct between 0 and 100),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  check (target_date is null or target_date >= start_date)
);
create index goals_user_status_idx on public.goals (user_id, status, target_date);
create trigger goals_updated_at before update on public.goals
  for each row execute function public.set_updated_at();

create table public.daily_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  goal_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  notes text check (notes is null or char_length(notes) <= 2000),
  due_date date,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  status text not null default 'todo' check (status in ('todo', 'done', 'cancelled')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete set null (goal_id)
);
create index daily_tasks_user_due_idx on public.daily_tasks (user_id, due_date);
create index daily_tasks_goal_idx on public.daily_tasks (goal_id) where goal_id is not null;
create trigger daily_tasks_updated_at before update on public.daily_tasks
  for each row execute function public.set_updated_at();

create table public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  goal_id uuid,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  description text check (description is null or char_length(description) <= 1000),
  category text not null check (category in (
    'health', 'fitness', 'mental_wellness', 'productivity', 'discipline', 'learning', 'personal_development'
  )),
  -- daily: every day
  -- weekdays: on the ISO weekdays listed in `weekdays` (1 = Monday ... 7 = Sunday)
  -- weekly: `times_per_week` completions any day of the week
  -- custom: every `interval_days` days counted from start_date
  frequency text not null check (frequency in ('daily', 'weekdays', 'weekly', 'custom')),
  weekdays smallint[] not null default '{}',
  times_per_week smallint check (times_per_week is null or times_per_week between 1 and 7),
  interval_days smallint check (interval_days is null or interval_days between 2 and 365),
  start_date date not null default current_date,
  target_value numeric(10, 2) check (target_value is null or target_value > 0),
  target_unit text check (target_unit is null or char_length(target_unit) <= 30),
  reminder_enabled boolean not null default false,
  reminder_time time,
  color text check (color is null or color ~ '^#[0-9a-fA-F]{6}$'),
  is_archived boolean not null default false,
  archived_at timestamptz,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete set null (goal_id),
  check (weekdays <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]),
  check (frequency <> 'weekdays' or cardinality(weekdays) between 1 and 7),
  check (frequency <> 'weekly' or times_per_week is not null),
  check (frequency <> 'custom' or interval_days is not null),
  check (not reminder_enabled or reminder_time is not null)
);
-- One active habit per name per user (case-insensitive).
create unique index habits_user_name_active_uidx on public.habits (user_id, lower(btrim(name))) where not is_archived;
create index habits_user_active_idx on public.habits (user_id, is_archived, sort_order);
create trigger habits_updated_at before update on public.habits
  for each row execute function public.set_updated_at();

create table public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  habit_id uuid not null,
  log_date date not null,
  -- skipped / not_applicable are recorded but never counted as failures.
  status text not null check (status in ('completed', 'partial', 'skipped', 'not_applicable')),
  value numeric(10, 2) check (value is null or value >= 0),
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (habit_id, user_id) references public.habits (id, user_id) on delete cascade,
  -- Prevent duplicate entries for the same habit and tracking date.
  unique (habit_id, log_date)
);
create index habit_logs_user_date_idx on public.habit_logs (user_id, log_date);
create trigger habit_logs_updated_at before update on public.habit_logs
  for each row execute function public.set_updated_at();
