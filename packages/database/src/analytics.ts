import {
  addDays,
  bucketSeries,
  dailySeries,
  dateRange,
  dayCompletion,
  localDate,
  periodContaining,
  previousPeriod,
  previousRange,
  reportHighlights,
  summarizeMetric,
  type AnalyticsRange,
  type Direction,
  type HabitLogLite,
  type ISODate,
  type MetricSummary,
  type SeriesPoint,
} from "@lifeos/business-logic";
import type { Habit, Profile } from "@lifeos/types";
import { check, selectAll, type LifeosClient } from "./client";
import { getProfile } from "./profile";

/**
 * Analytics across modules for any date range, compared with the period just
 * before it. Everything is computed from the logged rows; days without
 * entries stay null and are left out of averages.
 */

export const ANALYTICS_METRICS = [
  { key: "score", label: "LIFEOS score", direction: "up", unit: "score" },
  { key: "habits", label: "Habit completion", direction: "up", unit: "pct" },
  { key: "sleep", label: "Sleep", direction: "up", unit: "minutes" },
  { key: "water", label: "Water", direction: "up", unit: "ml" },
  { key: "steps", label: "Steps", direction: "up", unit: "steps" },
  { key: "exercise", label: "Exercise", direction: "up", unit: "minutes" },
  { key: "weight", label: "Weight", direction: "neutral", unit: "kg" },
  { key: "mood", label: "Mood", direction: "up", unit: "rating" },
  { key: "stress", label: "Stress", direction: "down", unit: "rating" },
  { key: "calories", label: "Calories", direction: "neutral", unit: "kcal" },
] as const satisfies readonly { key: string; label: string; direction: Direction; unit: string }[];

export type AnalyticsMetricKey = (typeof ANALYTICS_METRICS)[number]["key"];
export type DailyMetrics = Record<AnalyticsMetricKey, SeriesPoint[]>;

/** One series per metric from `from` to `to`, nulls where nothing was logged. */
export async function getDailyMetrics(client: LifeosClient, from: ISODate, to: ISODate): Promise<DailyMetrics> {
  const all = <T,>(page: (a: number, b: number) => PromiseLike<{ data: T[] | null; error: { message: string; code?: string } | null }>) => selectAll<T>(page);
  const [summaries, habits, habitLogs, sleeps, water, metrics, workouts, moods, meals] = await Promise.all([
    all((a, b) => client.from("daily_summaries").select("summary_date, score").gte("summary_date", from).lte("summary_date", to).order("id").range(a, b)),
    all((a, b) => client.from("habits").select("*").order("id").range(a, b)),
    all((a, b) =>
      client.from("habit_logs").select("habit_id, log_date, status").gte("log_date", addDays(from, -7)).lte("log_date", to).order("id").range(a, b),
    ),
    all((a, b) =>
      client.from("sleep_logs").select("sleep_date, duration_minutes, is_nap").gte("sleep_date", from).lte("sleep_date", to).order("id").range(a, b),
    ),
    all((a, b) => client.from("water_logs").select("log_date, amount_ml").gte("log_date", from).lte("log_date", to).order("id").range(a, b)),
    all((a, b) =>
      client
        .from("health_metrics")
        .select("log_date, metric_type, value, measured_at")
        .in("metric_type", ["weight_kg", "steps", "exercise_minutes"])
        .gte("log_date", from)
        .lte("log_date", to)
        .order("measured_at", { ascending: true })
        .order("id")
        .range(a, b),
    ),
    all((a, b) => client.from("workout_logs").select("log_date, duration_minutes").gte("log_date", from).lte("log_date", to).order("id").range(a, b)),
    all((a, b) => client.from("mood_logs").select("log_date, mood, stress").gte("log_date", from).lte("log_date", to).order("id").range(a, b)),
    all((a, b) => client.from("meal_logs").select("log_date, calories").gte("log_date", from).lte("log_date", to).order("id").range(a, b)),
  ]);
  const series = (entries: { date: string; value: number }[], agg: "sum" | "avg" | "last" | "max") => dailySeries(from, to, entries, agg);

  return {
    score: series(summaries.filter((s) => s.score !== null).map((s) => ({ date: s.summary_date, value: s.score! })), "last"),
    habits: habitCompletionSeries(habits, habitLogs, from, to),
    sleep: series(
      sleeps
        .filter((s) => !s.is_nap && s.duration_minutes !== null)
        .map((s) => ({ date: s.sleep_date, value: s.duration_minutes! })),
      "sum",
    ),
    water: series(water.map((w) => ({ date: w.log_date, value: w.amount_ml })), "sum"),
    steps: series(metrics.filter((m) => m.metric_type === "steps").map((m) => ({ date: m.log_date, value: Number(m.value) })), "max"),
    exercise: series(
      [
        ...workouts.map((w) => ({ date: w.log_date, value: w.duration_minutes })),
        ...metrics.filter((m) => m.metric_type === "exercise_minutes").map((m) => ({ date: m.log_date, value: Number(m.value) })),
      ],
      "sum",
    ),
    weight: series(metrics.filter((m) => m.metric_type === "weight_kg").map((m) => ({ date: m.log_date, value: Number(m.value) })), "last"),
    mood: series(moods.filter((m) => m.mood !== null).map((m) => ({ date: m.log_date, value: m.mood as number })), "avg"),
    stress: series(moods.filter((m) => m.stress !== null).map((m) => ({ date: m.log_date, value: m.stress as number })), "avg"),
    // Meals without calories are left out; a day with none known stays null.
    calories: series(meals.filter((m) => m.calories !== null).map((m) => ({ date: m.log_date, value: m.calories! })), "sum"),
  };
}

/**
 * Habit completion per day. A day with no habit check-ins at all is null
 * (not tracked), not 0%. Archived habits count only before they were archived.
 */
function habitCompletionSeries(
  habits: Habit[],
  logs: { habit_id: string; log_date: string; status: string }[],
  from: ISODate,
  to: ISODate,
): SeriesPoint[] {
  const byHabit = new Map<string, HabitLogLite[]>();
  const checkedDays = new Set<string>();
  for (const l of logs) {
    const list = byHabit.get(l.habit_id) ?? [];
    list.push({ log_date: l.log_date, status: l.status });
    byHabit.set(l.habit_id, list);
    checkedDays.add(l.log_date);
  }
  return dateRange(from, to).map((date) => {
    if (!checkedDays.has(date)) return { date, value: null };
    const active = habits
      .filter((h) => !h.archived_at || date < h.archived_at.slice(0, 10))
      .map((h) => ({ ...h, is_archived: false }));
    return { date, value: dayCompletion(active, byHabit, date).rate };
  });
}

export interface AnalyticsData {
  profile: Profile;
  range: AnalyticsRange;
  previous: { from: ISODate; to: ISODate };
  metrics: (MetricSummary & { unit: string; chart: SeriesPoint[] })[];
}

export async function getAnalytics(client: LifeosClient, range: AnalyticsRange): Promise<AnalyticsData> {
  const profile = await getProfile(client);
  if (!profile) throw new Error("Profile not found");
  const previous = previousRange(range);
  const all = await getDailyMetrics(client, previous.from, range.to);
  const split = range.days; // the current range is the last `days` points
  return {
    profile,
    range,
    previous,
    metrics: ANALYTICS_METRICS.map((m) => {
      const points = all[m.key];
      const current = points.slice(points.length - split);
      const summary = summarizeMetric(m.key, m.label, m.direction, current, points.slice(0, points.length - split));
      // Weekly and monthly points are the average of the logged days in them.
      return { ...summary, unit: m.unit, chart: bucketSeries(current, range.bucket) };
    }),
  };
}

// ---------------------------------------------------------------- reports

export interface PeriodReport {
  profile: Profile;
  period: "week" | "month";
  from: ISODate;
  /** End of the period, or today while the period is still running. */
  to: ISODate;
  inProgress: boolean;
  previous: { from: ISODate; to: ISODate };
  metrics: (MetricSummary & { unit: string })[];
  habits: { name: string; rate: number | null; done: number }[];
  workouts: { count: number; minutes: number };
  journalEntries: number;
  goalsCompleted: string[];
  disciplineSetbacks: number;
  highlights: string[];
}

/** A weekly or monthly report for the period that contains `date` (default: today). */
export async function getPeriodReport(client: LifeosClient, period: "week" | "month", date?: ISODate): Promise<PeriodReport> {
  const profile = await getProfile(client);
  if (!profile) throw new Error("Profile not found");
  const today = localDate(profile.timezone);
  const anchor = date && date <= today ? date : today;
  const { from, to: end } = periodContaining(period, anchor);
  const to = end > today ? today : end;
  const prev = previousPeriod(period, anchor);

  const [current, before, habitsR, logs, workouts, journalsR, goalsR, setbacksR] = await Promise.all([
    getDailyMetrics(client, from, to),
    getDailyMetrics(client, prev.from, prev.to),
    client.from("habits").select("id, name, is_archived, archived_at").order("sort_order"),
    selectAll((a, b) => client.from("habit_logs").select("habit_id, log_date, status").gte("log_date", from).lte("log_date", to).order("id").range(a, b)),
    selectAll((a, b) => client.from("workout_logs").select("duration_minutes").gte("log_date", from).lte("log_date", to).order("id").range(a, b)),
    client.from("journals").select("id", { count: "exact", head: true }).gte("entry_date", from).lte("entry_date", to),
    client.from("goals").select("title, completed_at").eq("status", "completed").gte("completed_at", `${addDays(from, -1)}T00:00:00Z`),
    client.from("discipline_logs").select("id", { count: "exact", head: true }).eq("is_relapse", true).gte("log_date", from).lte("log_date", to),
  ]);
  const metrics = ANALYTICS_METRICS.map((m) => ({
    ...summarizeMetric(m.key, m.label, m.direction, current[m.key], before[m.key]),
    unit: m.unit,
  }));
  const habits = check(habitsR)
    .filter((h) => !h.archived_at || h.archived_at.slice(0, 10) > from)
    .map((h) => {
      const own = logs.filter((l) => l.habit_id === h.id);
      const counted = own.filter((l) => l.status !== "skipped" && l.status !== "not_applicable");
      const credit = counted.reduce((a, l) => a + (l.status === "completed" ? 1 : l.status === "partial" ? 0.5 : 0), 0);
      return {
        name: h.name,
        // Share of checked-in days that were done; null when never checked in.
        rate: counted.length ? Math.round((credit / counted.length) * 100) : null,
        done: own.filter((l) => l.status === "completed").length,
      };
    });
  if (journalsR.error) throw journalsR.error;
  if (setbacksR.error) throw setbacksR.error;
  return {
    profile,
    period,
    from,
    to,
    inProgress: end > today,
    previous: prev,
    metrics,
    habits,
    workouts: { count: workouts.length, minutes: workouts.reduce((a, w) => a + w.duration_minutes, 0) },
    journalEntries: journalsR.count ?? 0,
    goalsCompleted: check(goalsR)
      .filter((g) => {
        if (!g.completed_at) return false;
        const d = localDate(profile.timezone, new Date(g.completed_at));
        return d >= from && d <= to;
      })
      .map((g) => g.title),
    disciplineSetbacks: setbacksR.count ?? 0,
    highlights: reportHighlights(metrics, period),
  };
}

/** Daily rows for CSV export. Unknown values stay empty. */
export async function getExportRows(client: LifeosClient, from: ISODate, to: ISODate) {
  const m = await getDailyMetrics(client, from, to);
  const header = [
    "date",
    "lifeos_score",
    "habit_completion_pct",
    "sleep_minutes",
    "water_ml",
    "steps",
    "exercise_minutes",
    "weight_kg",
    "mood_1_5",
    "stress_1_5",
    "calories_kcal",
  ];
  const keys: AnalyticsMetricKey[] = ["score", "habits", "sleep", "water", "steps", "exercise", "weight", "mood", "stress", "calories"];
  const rows = m.score.map((p, i) => [p.date, ...keys.map((k) => m[k][i]!.value)]);
  return { header, rows };
}
