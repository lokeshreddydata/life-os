import {
  addDays,
  buildDailyBriefing,
  calculateBmi,
  bmiBand,
  computeDailyScore,
  currentStreak,
  dateRange,
  dayCompletion,
  greetingFor,
  isHabitDueOn,
  localDate,
  localHour,
  type Briefing,
  type DailyScore,
  type HabitLogLite,
} from "@lifeos/business-logic";
import type { DailyTask, Habit, HabitLogStatus, Profile } from "@lifeos/types";
import { check, checkMaybe, requireUserId, type LifeosClient } from "./client";

export interface DashboardHabit {
  habit: Habit;
  status: HabitLogStatus | null;
  streak: number;
}

export interface DayPoint {
  date: string;
  habitRate: number | null;
  score: number | null;
}

export interface DashboardData {
  profile: Profile;
  today: string;
  greeting: string;
  briefing: Briefing;
  score: DailyScore;
  habits: { due: DashboardHabit[]; completionRate: number | null; pending: number; totalActive: number };
  weight: { latestKg: number | null; measuredOn: string | null; previousKg: number | null };
  bmi: { value: number | null; label: string | null };
  waterMl: number;
  waterLogged: boolean;
  sleep: { minutes: number | null; quality: number | null };
  steps: number | null;
  exerciseMinutes: number | null;
  mood: { mood: number; stress: number | null; energy: number | null } | null;
  tasks: DailyTask[];
  activeGoals: { id: string; title: string; timeframe: string; target_date: string | null; progress_pct: number }[];
  week: DayPoint[];
  /** True when the account has no tracked data at all yet. */
  isEmpty: boolean;
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

function groupBy<T>(rows: T[], key: (r: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const r of rows) {
    const k = key(r);
    const list = m.get(k);
    if (list) list.push(r);
    else m.set(k, [r]);
  }
  return m;
}

/**
 * Loads everything the Home dashboard needs in parallel and computes derived
 * values (score, completion, streaks, BMI). Every number comes from the
 * user's own rows; when there is no data the value is null, not zero.
 */
export async function getDashboardData(client: LifeosClient, now: Date = new Date()): Promise<DashboardData | null> {
  const userId = await requireUserId(client);
  const profile = checkMaybe(await client.from("profiles").select("*").eq("id", userId).maybeSingle());
  if (!profile) return null;

  const tz = profile.timezone;
  const today = localDate(tz, now);
  const weekStart = addDays(today, -6);
  const historyStart = addDays(today, -90); // for streaks

  const [habitsR, logsR, waterR, metricsR, weightR, sleepR, workoutR, moodR, tasksR, goalsR, mealsR] = await Promise.all([
    client.from("habits").select("*").eq("is_archived", false).order("sort_order").order("created_at"),
    client.from("habit_logs").select("habit_id, log_date, status").gte("log_date", historyStart).lte("log_date", today),
    client.from("water_logs").select("amount_ml, log_date").gte("log_date", weekStart).lte("log_date", today),
    client
      .from("health_metrics")
      .select("metric_type, value, log_date")
      .in("metric_type", ["steps", "exercise_minutes"])
      .gte("log_date", weekStart)
      .lte("log_date", today),
    client
      .from("health_metrics")
      .select("value, log_date, measured_at")
      .eq("metric_type", "weight_kg")
      .order("measured_at", { ascending: false })
      .limit(2),
    client
      .from("sleep_logs")
      .select("duration_minutes, quality, sleep_date, is_nap")
      .gte("sleep_date", weekStart)
      .lte("sleep_date", today),
    client.from("workout_logs").select("duration_minutes, log_date").gte("log_date", weekStart).lte("log_date", today),
    client.from("mood_logs").select("log_date, mood, stress, energy").gte("log_date", weekStart).lte("log_date", today),
    client
      .from("daily_tasks")
      .select("*")
      .or(`due_date.eq.${today},and(due_date.lt.${today},status.eq.todo)`)
      .neq("status", "cancelled")
      .order("status")
      .order("priority")
      .order("created_at"),
    client
      .from("goals")
      .select("id, title, timeframe, target_date, progress_pct")
      .eq("status", "active")
      .order("target_date", { ascending: true, nullsFirst: false })
      .limit(5),
    client.from("meal_logs").select("calories, protein_g, log_date").gte("log_date", weekStart).lte("log_date", today),
  ]);

  const habits = check(habitsR);
  const logs = check(logsR);
  const water = check(waterR);
  const metrics = check(metricsR);
  const weights = check(weightR);
  const sleeps = check(sleepR);
  const workouts = check(workoutR);
  const moods = check(moodR);
  const tasks = check(tasksR);
  const goals = check(goalsR);
  const meals = check(mealsR);

  const logsByHabit = new Map<string, HabitLogLite[]>();
  for (const l of logs) {
    const list = logsByHabit.get(l.habit_id) ?? [];
    list.push({ log_date: l.log_date, status: l.status });
    logsByHabit.set(l.habit_id, list);
  }

  const waterByDate = groupBy(water, (r) => r.log_date);
  const sleepByDate = groupBy(sleeps.filter((s) => !s.is_nap), (r) => r.sleep_date);
  const workoutsByDate = groupBy(workouts, (r) => r.log_date);
  const mealsByDate = groupBy(meals, (r) => r.log_date);
  const moodByDate = new Map(moods.map((m) => [m.log_date, m]));
  const stepsByDate = groupBy(metrics.filter((m) => m.metric_type === "steps"), (r) => r.log_date);
  const exerciseMetricByDate = groupBy(metrics.filter((m) => m.metric_type === "exercise_minutes"), (r) => r.log_date);

  const personalCategories = new Set(["learning", "personal_development"]);

  const dayInput = (date: string) => {
    const completion = dayCompletion(habits, logsByHabit, date);
    const credit = completion.completed + completion.partial * 0.5;
    const personalHabits = habits.filter((h) => personalCategories.has(h.category));
    const personalCompletion = dayCompletion(personalHabits, logsByHabit, date);
    const dayTasks = date === today ? tasks.filter((t) => t.due_date === today) : [];
    const waterRows = waterByDate.get(date);
    const sleepRows = sleepByDate.get(date);
    const stepRows = stepsByDate.get(date);
    const workoutRows = workoutsByDate.get(date);
    const exerciseRows = exerciseMetricByDate.get(date);
    const mealRows = mealsByDate.get(date);
    const mood = moodByDate.get(date) ?? null;
    const exerciseMinutes =
      workoutRows || exerciseRows
        ? sum((workoutRows ?? []).map((w) => w.duration_minutes)) + sum((exerciseRows ?? []).map((e) => Number(e.value)))
        : null;
    const calories = mealRows?.some((m) => m.calories !== null) ? sum(mealRows.map((m) => m.calories ?? 0)) : null;
    const protein = mealRows?.some((m) => m.protein_g !== null) ? sum(mealRows.map((m) => Number(m.protein_g ?? 0))) : null;
    const sleepMinutes = sleepRows ? sum(sleepRows.map((s) => s.duration_minutes ?? 0)) : null;
    const qualities = (sleepRows ?? []).map((s) => s.quality).filter((q): q is number => q !== null);

    return {
      completion,
      values: {
        waterMl: waterRows ? sum(waterRows.map((w) => w.amount_ml)) : null,
        // Step entries are running daily totals: use the highest reading for the day.
        steps: stepRows ? Math.max(...stepRows.map((s) => Number(s.value))) : null,
        exerciseMinutes,
        sleepMinutes,
        sleepQuality: qualities.length ? Math.round(qualities.reduce((a, b) => a + b, 0) / qualities.length) : null,
        mood,
        tasksDue: dayTasks.length,
        tasksDone: dayTasks.filter((t) => t.status === "done").length,
      },
      score: computeDailyScore({
        weights: profile.score_weights as Record<string, number>,
        habits: {
          countableDue: completion.due - completion.excused,
          credit,
          // Today is in progress: pending habits are not failures until the day ends.
          checkedIn: date === today ? completion.due - completion.pending : completion.due,
        },
        activity: {
          steps: stepRows ? Math.max(...stepRows.map((s) => Number(s.value))) : null,
          stepTarget: profile.step_target,
          exerciseMinutes,
          exerciseTarget: profile.exercise_target_minutes,
        },
        sleep: {
          minutes: sleepMinutes,
          targetMinutes: profile.sleep_target_minutes,
          quality: qualities.length ? qualities.reduce((a, b) => a + b, 0) / qualities.length : null,
        },
        nutrition: {
          waterMl: waterRows ? sum(waterRows.map((w) => w.amount_ml)) : null,
          waterTargetMl: profile.water_target_ml,
          calories,
          calorieTarget: profile.calorie_target,
          proteinG: protein,
          proteinTargetG: profile.protein_target_g,
        },
        mental: { mood: mood?.mood ?? null, stress: mood?.stress ?? null, energy: mood?.energy ?? null },
        personal: {
          due: dayTasks.length + (personalCompletion.due - personalCompletion.excused),
          done:
            dayTasks.filter((t) => t.status === "done").length + personalCompletion.completed + personalCompletion.partial * 0.5,
          checkedIn:
            date === today
              ? dayTasks.filter((t) => t.status === "done").length + (personalCompletion.due - personalCompletion.pending)
              : undefined,
        },
      }),
    };
  };

  const todayData = dayInput(today);
  const week: DayPoint[] = dateRange(weekStart, today).map((date) => {
    const d = date === today ? todayData : dayInput(date);
    return { date, habitRate: d.completion.rate, score: d.score.score };
  });

  const due: DashboardHabit[] = habits
    .filter((h) => isHabitDueOn(h, today, logsByHabit.get(h.id) ?? []))
    .map((habit) => {
      const hl = logsByHabit.get(habit.id) ?? [];
      const status = (hl.find((l) => l.log_date === today)?.status ?? null) as HabitLogStatus | null;
      return { habit, status, streak: currentStreak(habit, hl, today) };
    });

  const latest = weights[0] ?? null;
  const latestKg = latest ? Number(latest.value) : null;
  const bmiValue = latestKg && profile.height_cm ? calculateBmi(latestKg, Number(profile.height_cm)) : null;
  const greeting = greetingFor(localHour(tz, now));
  const v = todayData.values;

  const briefing = buildDailyBriefing({
    greeting,
    name: profile.display_name,
    pendingHabits: todayData.completion.pending,
    dueHabits: todayData.completion.due,
    waterMl: v.waterMl,
    waterTargetMl: profile.water_target_ml,
    steps: v.steps,
    stepTarget: profile.step_target,
    exerciseMinutes: v.exerciseMinutes,
    exerciseTarget: profile.exercise_target_minutes,
    sleepLogged: v.sleepMinutes !== null,
    moodLogged: v.mood !== null,
    tasksDue: v.tasksDue,
    tasksDone: v.tasksDone,
    activeGoals: goals.length,
  });

  const isEmpty =
    habits.length === 0 &&
    weights.length === 0 &&
    water.length === 0 &&
    sleeps.length === 0 &&
    moods.length === 0 &&
    workouts.length === 0 &&
    metrics.length === 0;

  return {
    profile,
    today,
    greeting,
    briefing,
    score: todayData.score,
    habits: {
      due,
      completionRate: todayData.completion.rate,
      pending: todayData.completion.pending,
      totalActive: habits.length,
    },
    weight: {
      latestKg,
      measuredOn: latest?.log_date ?? null,
      previousKg: weights[1] ? Number(weights[1].value) : null,
    },
    bmi: { value: bmiValue, label: bmiValue ? bmiBand(bmiValue).label : null },
    waterMl: v.waterMl ?? 0,
    waterLogged: v.waterMl !== null,
    sleep: { minutes: v.sleepMinutes, quality: v.sleepQuality },
    steps: v.steps,
    exerciseMinutes: v.exerciseMinutes,
    mood: v.mood ? { mood: v.mood.mood, stress: v.mood.stress, energy: v.mood.energy } : null,
    tasks,
    activeGoals: goals,
    week,
    isEmpty,
  };
}

/** Stores today's computed score so analytics and AI can use history. */
export async function saveDailySummary(client: LifeosClient, data: DashboardData) {
  const userId = await requireUserId(client);
  check(
    await client.from("daily_summaries").upsert(
      {
        user_id: userId,
        summary_date: data.today,
        score: data.score.score,
        score_breakdown: JSON.parse(JSON.stringify(data.score)),
        habit_completion_pct: data.habits.completionRate,
        water_ml: data.waterLogged ? data.waterMl : null,
        sleep_minutes: data.sleep.minutes,
        steps: data.steps,
        exercise_minutes: data.exerciseMinutes,
        mood: data.mood?.mood ?? null,
      },
      { onConflict: "user_id,summary_date" },
    ),
  );
}

export type { Profile };
export { localDate };
