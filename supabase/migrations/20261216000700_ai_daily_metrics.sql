-- LIFEOS migration 0700: per-day metrics for LIFEOS Intelligence.
--
-- The AI functions need a compact, per-day view of the user's own logs. This
-- runs as the caller (security invoker), so row level security decides what
-- it can read: a user only ever gets their own days. Days with nothing logged
-- return nulls, never zeros. Journals, notes and health records are not read.

create or replace function public.daily_metrics(p_from date, p_to date)
returns table (
  day date,
  sleep_minutes integer,
  water_ml integer,
  steps integer,
  exercise_minutes integer,
  weight_kg numeric,
  mood numeric,
  stress numeric,
  energy numeric,
  calories integer,
  habit_checkins integer,
  habit_done_pct integer
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if p_from is null or p_to is null or p_from > p_to then
    raise exception 'invalid range' using errcode = '22023';
  end if;
  if p_to - p_from > 400 then
    raise exception 'range too long (max 401 days)' using errcode = '22023';
  end if;
  return query
  with days as (select d::date as day from generate_series(p_from, p_to, interval '1 day') d),
  sl as (
    select s.sleep_date as day, sum(s.duration_minutes)::int as v
    from public.sleep_logs s
    where s.sleep_date between p_from and p_to and not s.is_nap and s.duration_minutes is not null
    group by 1
  ),
  wa as (select w.log_date as day, sum(w.amount_ml)::int as v from public.water_logs w where w.log_date between p_from and p_to group by 1),
  st as (
    select m.log_date as day, max(m.value)::int as v
    from public.health_metrics m where m.metric_type = 'steps' and m.log_date between p_from and p_to group by 1
  ),
  ex as (
    select x.day, sum(x.v)::int as v from (
      select w.log_date as day, w.duration_minutes::numeric as v from public.workout_logs w where w.log_date between p_from and p_to
      union all
      select m.log_date, m.value from public.health_metrics m where m.metric_type = 'exercise_minutes' and m.log_date between p_from and p_to
    ) x group by 1
  ),
  wt as (
    select distinct on (m.log_date) m.log_date as day, round(m.value, 1) as v
    from public.health_metrics m where m.metric_type = 'weight_kg' and m.log_date between p_from and p_to
    order by m.log_date, m.measured_at desc
  ),
  mo as (
    select l.log_date as day, round(avg(l.mood), 1) as mood, round(avg(l.stress), 1) as stress, round(avg(l.energy), 1) as energy
    from public.mood_logs l where l.log_date between p_from and p_to group by 1
  ),
  ca as (
    select ml.log_date as day, sum(ml.calories)::int as v
    from public.meal_logs ml where ml.log_date between p_from and p_to and ml.calories is not null group by 1
  ),
  hb as (
    select h.log_date as day,
      count(*)::int as checkins,
      case when count(*) filter (where h.status not in ('skipped', 'not_applicable')) = 0 then null
        else round(100.0 * sum(case h.status when 'completed' then 1 when 'partial' then 0.5 else 0 end)
          / count(*) filter (where h.status not in ('skipped', 'not_applicable')))::int end as pct
    from public.habit_logs h where h.log_date between p_from and p_to group by 1
  )
  select days.day, sl.v, wa.v, st.v, ex.v, wt.v, mo.mood, mo.stress, mo.energy, ca.v, hb.checkins, hb.pct
  from days
  left join sl on sl.day = days.day
  left join wa on wa.day = days.day
  left join st on st.day = days.day
  left join ex on ex.day = days.day
  left join wt on wt.day = days.day
  left join mo on mo.day = days.day
  left join ca on ca.day = days.day
  left join hb on hb.day = days.day
  order by days.day;
end;
$$;

revoke all on function public.daily_metrics(date, date) from public, anon;
grant execute on function public.daily_metrics(date, date) to authenticated, service_role;
