begin;
select plan(14);

-- Two users.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a6', 'p6a@example.com'),
  ('00000000-0000-0000-0000-0000000000b6', 'p6b@example.com');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a6","role":"authenticated"}';

select throws_ok(
  $$select public.import_health_connect('[{"metric_type":"steps","value":100,"measured_at":"2026-12-16T05:00:00Z","log_date":"2026-12-16","external_id":"steps:2026-12-16:100"}]')$$,
  '42501', 'Health Connect is not connected', 'import refused without a connected integration');

insert into public.user_integrations (user_id, provider, status, consent_granted_at, scopes)
values ('00000000-0000-0000-0000-0000000000a6', 'health_connect', 'connected', now(), '{Steps}');

select is(
  public.import_health_connect(
    '[{"metric_type":"steps","value":100,"measured_at":"2026-12-16T05:00:00Z","log_date":"2026-12-16","external_id":"steps:2026-12-16:100"},
      {"metric_type":"weight_kg","value":72.5,"measured_at":"2026-12-16T02:00:00Z","log_date":"2026-12-16","external_id":"w1"},
      {"metric_type":"body_fat_pct","value":20,"measured_at":"2026-12-16T02:00:00Z","log_date":"2026-12-16","external_id":"x"}]',
    '[{"bedtime":"2026-12-15T17:00:00Z","wake_time":"2026-12-16T00:30:00Z","sleep_date":"2026-12-16","is_nap":false,"external_id":"s1"}]',
    '[{"workout_type":"Running","duration_minutes":45,"started_at":"2026-12-16T01:00:00Z","log_date":"2026-12-16","external_id":"e1"}]'),
  '{"metrics": 2, "sleep": 1, "workouts": 1}'::jsonb, 'imports supported records, ignores other metric types');

select is(
  public.import_health_connect(
    '[{"metric_type":"steps","value":100,"measured_at":"2026-12-16T05:00:00Z","log_date":"2026-12-16","external_id":"steps:2026-12-16:100"},
      {"metric_type":"steps","value":900,"measured_at":"2026-12-16T09:00:00Z","log_date":"2026-12-16","external_id":"steps:2026-12-16:900"}]',
    '[{"bedtime":"2026-12-15T17:00:00Z","wake_time":"2026-12-16T00:30:00Z","sleep_date":"2026-12-16","external_id":"s1"}]'),
  '{"metrics": 1, "sleep": 0, "workouts": 0}'::jsonb, 'a second sync skips records it already has');

select is((select count(*)::int from public.health_metrics where source = 'health_connect' and metric_type = 'steps'), 2, 'both step readings are kept (history never rewritten)');
select is((select source from public.sleep_logs where external_id = 's1'), 'health_connect', 'imported rows are marked as Health Connect');
select is((select user_id from public.workout_logs where external_id = 'e1'), '00000000-0000-0000-0000-0000000000a6'::uuid, 'rows belong to the caller');
select isnt((select last_synced_at from public.user_integrations where provider = 'health_connect'), null, 'last sync time recorded');

-- The other user sees none of it and cannot import into a connection they don't have.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b6","role":"authenticated"}';
select is((select count(*)::int from public.health_metrics), 0, 'other user sees no imported metrics');
select is((select count(*)::int from public.user_integrations), 0, 'other user sees no integration');
select throws_ok($$select public.import_health_connect()$$, '42501', 'Health Connect is not connected', 'other user cannot import');

-- Reminders and quiet hours rules.
select throws_ok(
  $$insert into public.reminders (user_id, reminder_type, title, time_of_day, repeat_every_minutes) values ('00000000-0000-0000-0000-0000000000b6', 'water', 'Water', '09:00', 60)$$,
  '23514', null, 'a repeating reminder needs an end time');
select lives_ok(
  $$insert into public.reminders (user_id, reminder_type, title, time_of_day, repeat_every_minutes, end_time) values ('00000000-0000-0000-0000-0000000000b6', 'water', 'Water', '09:00', 60, '17:00')$$,
  'repeating reminder with an end time is accepted');
select throws_ok(
  $$update public.notification_preferences set quiet_hours_start = '22:00' where user_id = '00000000-0000-0000-0000-0000000000b6'$$,
  '23514', null, 'quiet hours need both a start and an end');

-- Every table in public has row level security on.
reset role;
select is(
  (select array_agg(c.relname::text order by c.relname) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  null, 'every public table has row level security enabled');

select * from finish();
rollback;
