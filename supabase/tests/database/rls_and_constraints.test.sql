-- LIFEOS database tests (pgTAP). Run with: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- Two independent users.
insert into auth.users (id, email, raw_user_meta_data, aud, role)
values
  ('11111111-1111-1111-1111-111111111111', 'a@test.local', '{"display_name":"Alex"}', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.local', '{}', 'authenticated', 'authenticated');

select is((select display_name from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  'Alex', 'sign-up trigger creates a profile with the display name');
select is((select count(*)::int from public.notification_preferences where user_id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222')), 2,
  'sign-up trigger creates notification preferences');
select is((select water_target_ml from public.profiles where id = '22222222-2222-2222-2222-222222222222'),
  null, 'targets start unset (not configured), not zero');

-- Act as user A.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select lives_ok($$ insert into public.habits (id, user_id, name, category, frequency)
  values ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Drink water', 'health', 'daily') $$,
  'user can create own habit');
select throws_ok($$ insert into public.habits (user_id, name, category, frequency)
  values ('22222222-2222-2222-2222-222222222222', 'Sneaky', 'health', 'daily') $$,
  '42501', null, 'user cannot create a habit for another user');
select throws_ok($$ insert into public.habits (user_id, name, category, frequency)
  values ('11111111-1111-1111-1111-111111111111', 'drink WATER ', 'health', 'daily') $$,
  '23505', null, 'duplicate active habit names are rejected');
select throws_ok($$ insert into public.habits (user_id, name, category, frequency)
  values ('11111111-1111-1111-1111-111111111111', 'Gym', 'fitness', 'weekdays') $$,
  '23514', null, 'weekday habits need at least one weekday');
select lives_ok($$ insert into public.habit_logs (user_id, habit_id, log_date, status)
  values ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001', '2026-12-14', 'completed') $$,
  'user can log a habit');
select throws_ok($$ insert into public.habit_logs (user_id, habit_id, log_date, status)
  values ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001', '2026-12-14', 'skipped') $$,
  '23505', null, 'duplicate habit log for the same date is rejected');

select lives_ok($$ insert into public.health_metrics (id, user_id, metric_type, value, log_date)
  values ('bbbbbbbb-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'weight_kg', 72.4, '2026-12-14') $$,
  'user can record weight');
select throws_ok($$ insert into public.health_metrics (user_id, metric_type, value, log_date)
  values ('11111111-1111-1111-1111-111111111111', 'weight_kg', 4000, '2026-12-14') $$,
  '23514', null, 'implausible weight is rejected');
select throws_ok($$ update public.health_metrics set value = 70 where id = 'bbbbbbbb-0000-0000-0000-000000000001' $$,
  '42501', null, 'historical measurements cannot be overwritten');

select lives_ok($$ insert into public.sleep_logs (user_id, bedtime, wake_time, sleep_date)
  values ('11111111-1111-1111-1111-111111111111', '2026-12-13 23:15+00', '2026-12-14 06:45+00', '2026-12-14') $$,
  'sleep entry crossing midnight is accepted');
select is((select duration_minutes from public.sleep_logs limit 1), 450, 'sleep duration is computed across midnight');
select throws_ok($$ insert into public.sleep_logs (user_id, bedtime, wake_time, sleep_date)
  values ('11111111-1111-1111-1111-111111111111', '2026-12-14 07:00+00', '2026-12-14 06:00+00', '2026-12-14') $$,
  '23514', null, 'wake time before bedtime is rejected');

select throws_ok($$ update public.profiles set timezone = 'Mars/Olympus' where id = '11111111-1111-1111-1111-111111111111' $$,
  '22023', null, 'invalid timezone is rejected');
select throws_ok($$ update public.profiles set score_weights = '{"habits":30,"luck":10}' where id = '11111111-1111-1111-1111-111111111111' $$,
  '22023', null, 'unknown score weight keys are rejected');

select throws_ok($$ insert into public.ai_conversations (id, user_id) values ('cccccccc-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111');
  insert into public.ai_messages (user_id, conversation_id, role, content)
  values ('11111111-1111-1111-1111-111111111111', 'cccccccc-0000-0000-0000-000000000001', 'assistant', 'forged') $$,
  '42501', null, 'clients cannot write AI messages directly');

-- Act as user B: none of A's data is visible or changeable.
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
select is((select count(*)::int from public.habits), 0, 'user B cannot see user A habits');
select is((select count(*)::int from public.profiles), 1, 'user B sees only their own profile');
select is((select count(*)::int from public.health_metrics), 0, 'user B cannot see user A measurements');
select is_empty($$ update public.habits set name = 'hijacked' where id = 'aaaaaaaa-0000-0000-0000-000000000001' returning id $$,
  'user B cannot update user A habit');
select throws_ok($$ insert into public.habit_logs (user_id, habit_id, log_date, status)
  values ('22222222-2222-2222-2222-222222222222', 'aaaaaaaa-0000-0000-0000-000000000001', '2026-12-15', 'completed') $$,
  '23503', null, 'user B cannot log against user A habit (composite FK)');

-- Anonymous visitors have no table access.
reset role;
set local role anon;
select throws_ok($$ select * from public.profiles $$, '42501', null, 'anon cannot read profiles');

select * from finish();
rollback;
