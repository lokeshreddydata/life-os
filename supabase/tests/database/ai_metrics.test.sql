-- daily_metrics(): per-day aggregates for the AI, under the caller's RLS.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email, aud, role) values
  ('33333333-3333-3333-3333-333333333333', 'm1@test.local', 'authenticated', 'authenticated'),
  ('44444444-4444-4444-4444-444444444444', 'm2@test.local', 'authenticated', 'authenticated');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
insert into public.water_logs (user_id, amount_ml, log_date) values
  ('33333333-3333-3333-3333-333333333333', 250, '2026-12-10'),
  ('33333333-3333-3333-3333-333333333333', 500, '2026-12-10');
insert into public.sleep_logs (user_id, bedtime, wake_time, sleep_date, is_nap) values
  ('33333333-3333-3333-3333-333333333333', '2026-12-09 17:00+00', '2026-12-10 01:00+00', '2026-12-10', false),
  ('33333333-3333-3333-3333-333333333333', '2026-12-10 09:00+00', '2026-12-10 09:30+00', '2026-12-10', true);
insert into public.habits (id, user_id, name, category, frequency) values
  ('dddddddd-0000-0000-0000-000000000001', '33333333-3333-3333-3333-333333333333', 'Walk', 'fitness', 'daily'),
  ('dddddddd-0000-0000-0000-000000000002', '33333333-3333-3333-3333-333333333333', 'Read', 'learning', 'daily');
insert into public.habit_logs (user_id, habit_id, log_date, status) values
  ('33333333-3333-3333-3333-333333333333', 'dddddddd-0000-0000-0000-000000000001', '2026-12-10', 'completed'),
  ('33333333-3333-3333-3333-333333333333', 'dddddddd-0000-0000-0000-000000000002', '2026-12-10', 'skipped');

select is((select count(*)::int from public.daily_metrics('2026-12-09', '2026-12-11')), 3, 'one row per day');
select is((select water_ml from public.daily_metrics('2026-12-10', '2026-12-10')), 750, 'water is summed');
select is((select sleep_minutes from public.daily_metrics('2026-12-10', '2026-12-10')), 480, 'naps are left out of sleep');
select is((select habit_done_pct from public.daily_metrics('2026-12-10', '2026-12-10')), 100, 'skipped habits are excused');
select ok((select water_ml is null and sleep_minutes is null and habit_done_pct is null from public.daily_metrics('2026-12-09', '2026-12-09')),
  'a day without logs is null, not zero');
select throws_ok($$ select * from public.daily_metrics('2026-12-10', '2026-12-01') $$, '22023', null, 'from after to is rejected');
select throws_ok($$ select * from public.daily_metrics('2024-01-01', '2026-12-01') $$, '22023', null, 'ranges over 401 days are rejected');

select set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}', true);
select ok((select water_ml is null and sleep_minutes is null from public.daily_metrics('2026-12-10', '2026-12-10')),
  'another user sees none of these logs');
select is((select prosecdef from pg_proc where proname = 'daily_metrics'), false, 'runs as the caller (security invoker)');

reset role;
set local role anon;
select throws_ok($$ select * from public.daily_metrics('2026-12-10', '2026-12-10') $$, '42501', null, 'anon cannot call it');

select * from finish();
rollback;
