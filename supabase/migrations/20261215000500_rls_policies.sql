-- LIFEOS migration 0500: Row Level Security.
-- Every user-owned table has RLS enabled. Users can only see and change their
-- own rows. The anon role gets no table access at all.

-- Remove default anon privileges on every application table.
revoke all on all tables in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;

alter table public.profiles enable row level security;
alter table public.notification_preferences enable row level security;

create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "profiles: update own" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- Profiles are created by the sign-up trigger; no insert/delete from clients
-- (deleting the auth user cascades).

create policy "notification_preferences: read own" on public.notification_preferences
  for select to authenticated using (user_id = (select auth.uid()));
create policy "notification_preferences: update own" on public.notification_preferences
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Standard owner policies (select / insert / update / delete) for tables with
-- a user_id column.
do $$
declare
  t text;
begin
  foreach t in array array[
    'goals', 'daily_tasks', 'habits', 'habit_logs',
    'sleep_logs', 'water_logs', 'meal_logs', 'workout_logs', 'mood_logs',
    'discipline_trackers', 'discipline_logs',
    'journals', 'health_records', 'medications', 'reminders',
    'daily_summaries', 'ai_conversations', 'user_integrations'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "%1$s: read own" on public.%1$I for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format('create policy "%1$s: insert own" on public.%1$I for insert to authenticated with check (user_id = (select auth.uid()))', t);
    execute format('create policy "%1$s: update own" on public.%1$I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('create policy "%1$s: delete own" on public.%1$I for delete to authenticated using (user_id = (select auth.uid()))', t);
  end loop;
end;
$$;

-- health_metrics is append-only history: insert, read and delete (to remove
-- a mistaken entry), but never update an existing measurement.
alter table public.health_metrics enable row level security;
create policy "health_metrics: read own" on public.health_metrics
  for select to authenticated using (user_id = (select auth.uid()));
create policy "health_metrics: insert own" on public.health_metrics
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "health_metrics: delete own" on public.health_metrics
  for delete to authenticated using (user_id = (select auth.uid()));
revoke update on public.health_metrics from authenticated;

-- AI output is written only by Edge Functions (service role). Users can read
-- and delete their own AI data.
alter table public.ai_insights enable row level security;
alter table public.ai_messages enable row level security;
create policy "ai_insights: read own" on public.ai_insights
  for select to authenticated using (user_id = (select auth.uid()));
create policy "ai_insights: delete own" on public.ai_insights
  for delete to authenticated using (user_id = (select auth.uid()));
create policy "ai_messages: read own" on public.ai_messages
  for select to authenticated using (user_id = (select auth.uid()));
create policy "ai_messages: delete own" on public.ai_messages
  for delete to authenticated using (user_id = (select auth.uid()));
revoke insert, update on public.ai_insights, public.ai_messages from authenticated;

-- Server-only helper functions are not callable through the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
