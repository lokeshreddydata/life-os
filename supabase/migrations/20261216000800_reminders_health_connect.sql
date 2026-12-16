-- LIFEOS migration 0800: Phase 6 reminders and Android Health Connect import.

-- Quiet hours are either both set or both empty.
alter table public.notification_preferences
  add constraint notification_preferences_quiet_pair
  check ((quiet_hours_start is null) = (quiet_hours_end is null));

-- A repeating reminder needs an end time after its start.
alter table public.reminders
  add constraint reminders_repeat_window
  check (repeat_every_minutes is null or (end_time is not null and end_time > time_of_day));

-- ---------------------------------------------------------------------------
-- import_health_connect: stores records read on the phone from Health Connect.
-- Runs as the caller (RLS applies). Only works while the user's Health Connect
-- integration is connected, so nothing is imported without consent. Records
-- already imported (same Health Connect id) are skipped, never overwritten.
-- ---------------------------------------------------------------------------
create or replace function public.import_health_connect(
  p_metrics jsonb default '[]'::jsonb,
  p_sleep jsonb default '[]'::jsonb,
  p_workouts jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  n_metrics integer;
  n_sleep integer;
  n_workouts integer;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.user_integrations
    where user_id = uid and provider = 'health_connect' and status = 'connected'
  ) then
    raise exception 'Health Connect is not connected' using errcode = '42501';
  end if;
  if jsonb_array_length(p_metrics) > 5000 or jsonb_array_length(p_sleep) > 5000 or jsonb_array_length(p_workouts) > 5000 then
    raise exception 'too many records in one import' using errcode = '22023';
  end if;

  insert into public.health_metrics (user_id, metric_type, value, measured_at, log_date, source, external_id)
  select uid, m.metric_type, m.value, m.measured_at, m.log_date, 'health_connect', m.external_id
  from jsonb_to_recordset(p_metrics) as m(metric_type text, value numeric, measured_at timestamptz, log_date date, external_id text)
  where m.metric_type in ('steps', 'weight_kg', 'resting_heart_rate_bpm') and m.external_id is not null
  on conflict do nothing;
  get diagnostics n_metrics = row_count;

  insert into public.sleep_logs (user_id, bedtime, wake_time, sleep_date, is_nap, source, external_id)
  select uid, s.bedtime, s.wake_time, s.sleep_date, coalesce(s.is_nap, false), 'health_connect', s.external_id
  from jsonb_to_recordset(p_sleep) as s(bedtime timestamptz, wake_time timestamptz, sleep_date date, is_nap boolean, external_id text)
  where s.external_id is not null
  on conflict do nothing;
  get diagnostics n_sleep = row_count;

  insert into public.workout_logs (user_id, workout_type, duration_minutes, started_at, log_date, source, external_id)
  select uid, w.workout_type, w.duration_minutes, w.started_at, w.log_date, 'health_connect', w.external_id
  from jsonb_to_recordset(p_workouts) as w(workout_type text, duration_minutes integer, started_at timestamptz, log_date date, external_id text)
  where w.external_id is not null
  on conflict do nothing;
  get diagnostics n_workouts = row_count;

  update public.user_integrations
  set last_synced_at = now(), last_error = null
  where user_id = uid and provider = 'health_connect';

  return jsonb_build_object('metrics', n_metrics, 'sleep', n_sleep, 'workouts', n_workouts);
end;
$$;

revoke all on function public.import_health_connect(jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.import_health_connect(jsonb, jsonb, jsonb) to authenticated;
