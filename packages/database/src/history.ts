import {
  addDays,
  calculateBmi,
  dailySeries,
  daysMeetingTarget,
  localDate,
  minutesAfter6pm,
  movingAverage,
  seriesStats,
  sleepConsistency,
  weightChange,
  type BodyMeasurement,
  type SeriesPoint,
  type SeriesStats,
  type WeightChange,
} from "@lifeos/business-logic";
import type { HealthMetric, MoodLog, Profile, SleepLog, WaterLog, WorkoutLog } from "@lifeos/types";
import { check, type LifeosClient } from "./client";
import { getProfile } from "./profile";

/**
 * History queries for the health screens (sleep, hydration, weight, mood).
 * Each returns a per-day series over the range plus summary statistics.
 * Days without entries stay null; nothing is filled in or estimated.
 */

export interface HistoryRange {
  from: string;
  to: string;
  days: number;
}

/** The last `days` days, ending today in the user's time zone. */
export function rangeEndingToday(timezone: string, days: number): HistoryRange {
  const to = localDate(timezone);
  return { from: addDays(to, -(days - 1)), to, days };
}

async function profileOrThrow(client: LifeosClient): Promise<Profile> {
  const profile = await getProfile(client);
  if (!profile) throw new Error("Profile not found");
  return profile;
}

// ---------------------------------------------------------------- sleep

export interface SleepHistory {
  range: HistoryRange;
  targetMinutes: number | null;
  /** Main sleep per night (naps excluded), keyed by the morning the user woke up. */
  duration: SeriesPoint[];
  quality: SeriesPoint[];
  stats: SeriesStats;
  averageQuality: number | null;
  /** Average bedtime as minutes after 18:00 local; null without data. */
  averageBedtime: number | null;
  averageWakeTime: number | null;
  /** 0-100 from bedtime regularity; null under 3 nights. */
  consistency: number | null;
  target: { met: number; logged: number } | null;
  entries: SleepLog[];
}

export async function getSleepHistory(client: LifeosClient, days: number): Promise<SleepHistory> {
  const profile = await profileOrThrow(client);
  const range = rangeEndingToday(profile.timezone, days);
  const rows = check(
    await client
      .from("sleep_logs")
      .select("*")
      .gte("sleep_date", range.from)
      .lte("sleep_date", range.to)
      .order("wake_time", { ascending: true }),
  );
  const main = rows.filter((r) => !r.is_nap && r.duration_minutes !== null);
  const duration = dailySeries(range.from, range.to, main.map((r) => ({ date: r.sleep_date, value: r.duration_minutes! })), "sum");
  const quality = dailySeries(
    range.from,
    range.to,
    main.filter((r) => r.quality !== null).map((r) => ({ date: r.sleep_date, value: r.quality! })),
    "avg",
  );
  const bedtimes = main.map((r) => minutesAfter6pm(r.bedtime, profile.timezone));
  // Wake times as minutes after midnight, shifted by 6 h so the average stays sensible.
  const wakes = main.map((r) => (minutesAfter6pm(r.wake_time, profile.timezone) + 18 * 60) % 1440);
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const avgWake = avg(wakes);
  return {
    range,
    targetMinutes: profile.sleep_target_minutes,
    duration,
    quality,
    stats: seriesStats(duration),
    averageQuality: seriesStats(quality).average,
    averageBedtime: avg(bedtimes),
    averageWakeTime: avgWake === null ? null : (avgWake + 6 * 60) % 1440,
    consistency: sleepConsistency(bedtimes),
    target: daysMeetingTarget(duration, profile.sleep_target_minutes),
    entries: [...rows].reverse(),
  };
}

export async function deleteSleepLog(client: LifeosClient, id: string) {
  check(await client.from("sleep_logs").delete().eq("id", id));
}

// ---------------------------------------------------------------- water

export interface WaterHistory {
  range: HistoryRange;
  targetMl: number | null;
  daily: SeriesPoint[];
  stats: SeriesStats;
  target: { met: number; logged: number } | null;
  /** Today's individual entries, newest first. */
  today: WaterLog[];
  /** Every entry in the range, newest first. */
  entries: WaterLog[];
  todayTotalMl: number | null;
}

export async function getWaterHistory(client: LifeosClient, days: number): Promise<WaterHistory> {
  const profile = await profileOrThrow(client);
  const range = rangeEndingToday(profile.timezone, days);
  const rows = check(
    await client
      .from("water_logs")
      .select("*")
      .gte("log_date", range.from)
      .lte("log_date", range.to)
      .order("logged_at", { ascending: true }),
  );
  const daily = dailySeries(range.from, range.to, rows.map((r) => ({ date: r.log_date, value: r.amount_ml })), "sum");
  const today = rows.filter((r) => r.log_date === range.to).reverse();
  return {
    range,
    targetMl: profile.water_target_ml,
    daily,
    stats: seriesStats(daily),
    target: daysMeetingTarget(daily, profile.water_target_ml),
    today,
    entries: [...rows].reverse(),
    todayTotalMl: daily[daily.length - 1]?.value ?? null,
  };
}

export async function deleteWaterLog(client: LifeosClient, id: string) {
  check(await client.from("water_logs").delete().eq("id", id));
}

// ---------------------------------------------------------------- weight

export interface WeightHistory {
  range: HistoryRange;
  heightCm: number | null;
  /** Last measurement of each day. */
  daily: SeriesPoint[];
  /** 7-day trailing average of the logged days. */
  trend: SeriesPoint[];
  stats: SeriesStats;
  change: WeightChange | null;
  latest: { kg: number; date: string; bmi: number | null } | null;
  /** Every measurement in the range, newest first. */
  entries: HealthMetric[];
}

export async function getWeightHistory(client: LifeosClient, days: number): Promise<WeightHistory> {
  const profile = await profileOrThrow(client);
  const range = rangeEndingToday(profile.timezone, days);
  const [inRange, latestR] = await Promise.all([
    client
      .from("health_metrics")
      .select("*")
      .eq("metric_type", "weight_kg")
      .gte("log_date", range.from)
      .lte("log_date", range.to)
      .order("measured_at", { ascending: true }),
    // The latest measurement may be older than the range.
    client.from("health_metrics").select("*").eq("metric_type", "weight_kg").order("measured_at", { ascending: false }).limit(1),
  ]);
  const rows = check(inRange);
  const latestRow = check(latestR)[0] ?? null;
  const sorted = [...rows].sort((a, b) => a.log_date.localeCompare(b.log_date) || a.measured_at.localeCompare(b.measured_at));
  const daily = dailySeries(range.from, range.to, sorted.map((r) => ({ date: r.log_date, value: r.value })), "last");
  return {
    range,
    heightCm: profile.height_cm,
    daily,
    trend: movingAverage(daily, 7),
    stats: seriesStats(daily),
    change: weightChange(daily),
    latest: latestRow
      ? {
          kg: latestRow.value,
          date: latestRow.log_date,
          bmi: profile.height_cm ? calculateBmi(latestRow.value, profile.height_cm) : null,
        }
      : null,
    entries: [...rows].reverse(),
  };
}

/** Measurements are never edited; a wrong entry is deleted and logged again. */
export async function deleteHealthMetric(client: LifeosClient, id: string) {
  check(await client.from("health_metrics").delete().eq("id", id));
}

// ---------------------------------------------------------------- mood

export interface MoodHistory {
  range: HistoryRange;
  mood: SeriesPoint[];
  energy: SeriesPoint[];
  stress: SeriesPoint[];
  stats: { mood: SeriesStats; energy: SeriesStats; stress: SeriesStats };
  meditationMinutes: number | null;
  entries: MoodLog[];
}

export async function getMoodHistory(client: LifeosClient, days: number): Promise<MoodHistory> {
  const profile = await profileOrThrow(client);
  const range = rangeEndingToday(profile.timezone, days);
  const rows = check(
    await client
      .from("mood_logs")
      .select("*")
      .gte("log_date", range.from)
      .lte("log_date", range.to)
      .order("log_date", { ascending: true }),
  );
  const series = (key: "mood" | "energy" | "stress") =>
    dailySeries(
      range.from,
      range.to,
      rows.filter((r) => r[key] !== null).map((r) => ({ date: r.log_date, value: r[key] as number })),
      "last",
    );
  const mood = series("mood");
  const energy = series("energy");
  const stress = series("stress");
  const meditation = rows.map((r) => r.meditation_minutes).filter((m): m is number => m !== null);
  return {
    range,
    mood,
    energy,
    stress,
    stats: { mood: seriesStats(mood), energy: seriesStats(energy), stress: seriesStats(stress) },
    meditationMinutes: meditation.length ? meditation.reduce((a, b) => a + b, 0) : null,
    entries: [...rows].reverse(),
  };
}

export async function deleteMoodLog(client: LifeosClient, id: string) {
  check(await client.from("mood_logs").delete().eq("id", id));
}

// ---------------------------------------------------------------- activity

export interface ActivityHistory {
  range: HistoryRange;
  stepTarget: number | null;
  exerciseTargetMinutes: number | null;
  /** Highest step count logged each day (entries are "steps so far"). */
  steps: SeriesPoint[];
  /** Workouts plus logged exercise minutes, per day. */
  exercise: SeriesPoint[];
  stepStats: SeriesStats;
  exerciseStats: SeriesStats;
  stepsTarget: { met: number; logged: number } | null;
  exerciseTarget: { met: number; logged: number } | null;
  totalExerciseMinutes: number | null;
  workouts: WorkoutLog[];
  stepEntries: HealthMetric[];
}

export async function getActivityHistory(client: LifeosClient, days: number): Promise<ActivityHistory> {
  const profile = await profileOrThrow(client);
  const range = rangeEndingToday(profile.timezone, days);
  const [metricsR, workoutsR] = await Promise.all([
    client
      .from("health_metrics")
      .select("*")
      .in("metric_type", ["steps", "exercise_minutes"])
      .gte("log_date", range.from)
      .lte("log_date", range.to)
      .order("measured_at", { ascending: true }),
    client.from("workout_logs").select("*").gte("log_date", range.from).lte("log_date", range.to).order("created_at", { ascending: true }),
  ]);
  const metrics = check(metricsR);
  const workouts = check(workoutsR);
  const stepRows = metrics.filter((m) => m.metric_type === "steps");
  const steps = dailySeries(range.from, range.to, stepRows.map((m) => ({ date: m.log_date, value: Number(m.value) })), "max");
  const exercise = dailySeries(
    range.from,
    range.to,
    [
      ...workouts.map((w) => ({ date: w.log_date, value: w.duration_minutes })),
      ...metrics.filter((m) => m.metric_type === "exercise_minutes").map((m) => ({ date: m.log_date, value: Number(m.value) })),
    ],
    "sum",
  );
  const exerciseStats = seriesStats(exercise);
  return {
    range,
    stepTarget: profile.step_target,
    exerciseTargetMinutes: profile.exercise_target_minutes,
    steps,
    exercise,
    stepStats: seriesStats(steps),
    exerciseStats,
    stepsTarget: daysMeetingTarget(steps, profile.step_target),
    exerciseTarget: daysMeetingTarget(exercise, profile.exercise_target_minutes),
    totalExerciseMinutes: exerciseStats.loggedDays ? exercise.reduce((a, p) => a + (p.value ?? 0), 0) : null,
    workouts: [...workouts].reverse(),
    stepEntries: [...stepRows].reverse(),
  };
}

export async function deleteWorkoutLog(client: LifeosClient, id: string) {
  check(await client.from("workout_logs").delete().eq("id", id));
}

// ---------------------------------------------------------------- vitals

export interface VitalsHistory {
  range: HistoryRange;
  /** Average resting heart rate per day. */
  heartRate: SeriesPoint[];
  heartRateStats: SeriesStats;
  /** Average systolic / diastolic per day. */
  systolic: SeriesPoint[];
  diastolic: SeriesPoint[];
  systolicStats: SeriesStats;
  diastolicStats: SeriesStats;
  latestHeartRate: HealthMetric | null;
  latestBloodPressure: HealthMetric | null;
  entries: HealthMetric[];
}

export async function getVitalsHistory(client: LifeosClient, days: number): Promise<VitalsHistory> {
  const profile = await profileOrThrow(client);
  const range = rangeEndingToday(profile.timezone, days);
  const [rowsR, latestHrR, latestBpR] = await Promise.all([
    client
      .from("health_metrics")
      .select("*")
      .in("metric_type", ["resting_heart_rate_bpm", "blood_pressure_mmhg"])
      .gte("log_date", range.from)
      .lte("log_date", range.to)
      .order("measured_at", { ascending: true }),
    client.from("health_metrics").select("*").eq("metric_type", "resting_heart_rate_bpm").order("measured_at", { ascending: false }).limit(1),
    client.from("health_metrics").select("*").eq("metric_type", "blood_pressure_mmhg").order("measured_at", { ascending: false }).limit(1),
  ]);
  const rows = check(rowsR);
  const hr = rows.filter((r) => r.metric_type === "resting_heart_rate_bpm");
  const bp = rows.filter((r) => r.metric_type === "blood_pressure_mmhg" && r.value_secondary !== null);
  const heartRate = dailySeries(range.from, range.to, hr.map((r) => ({ date: r.log_date, value: Number(r.value) })), "avg");
  const systolic = dailySeries(range.from, range.to, bp.map((r) => ({ date: r.log_date, value: Number(r.value) })), "avg");
  const diastolic = dailySeries(range.from, range.to, bp.map((r) => ({ date: r.log_date, value: Number(r.value_secondary) })), "avg");
  return {
    range,
    heartRate,
    heartRateStats: seriesStats(heartRate),
    systolic,
    diastolic,
    systolicStats: seriesStats(systolic),
    diastolicStats: seriesStats(diastolic),
    latestHeartRate: check(latestHrR)[0] ?? null,
    latestBloodPressure: check(latestBpR)[0] ?? null,
    entries: [...rows].reverse(),
  };
}

// ---------------------------------------------------------------- body measurements

export interface BodyMeasurementSummary {
  type: BodyMeasurement;
  latest: { value: number; date: string } | null;
  /** Change from the first to the latest measurement in the range. */
  change: number | null;
  daily: SeriesPoint[];
}

export interface BodyHistory {
  range: HistoryRange;
  measurements: BodyMeasurementSummary[];
  entries: HealthMetric[];
}

const BODY_TYPES: BodyMeasurement[] = ["waist_cm", "hips_cm", "chest_cm", "arm_cm", "thigh_cm", "neck_cm", "body_fat_pct"];

export async function getBodyHistory(client: LifeosClient, days: number): Promise<BodyHistory> {
  const profile = await profileOrThrow(client);
  const range = rangeEndingToday(profile.timezone, days);
  const [rowsR, latestR] = await Promise.all([
    client
      .from("health_metrics")
      .select("*")
      .in("metric_type", BODY_TYPES)
      .gte("log_date", range.from)
      .lte("log_date", range.to)
      .order("measured_at", { ascending: true }),
    // Latest of each type, even before the range (small table per user).
    client.from("health_metrics").select("metric_type, value, log_date, measured_at").in("metric_type", BODY_TYPES).order("measured_at", { ascending: false }).limit(500),
  ]);
  const rows = check(rowsR);
  const all = check(latestR);
  const measurements = BODY_TYPES.map((type) => {
    const ofType = rows.filter((r) => r.metric_type === type).sort((a, b) => a.log_date.localeCompare(b.log_date) || a.measured_at.localeCompare(b.measured_at));
    const daily = dailySeries(range.from, range.to, ofType.map((r) => ({ date: r.log_date, value: Number(r.value) })), "last");
    const latestRow = all.find((r) => r.metric_type === type);
    const change = weightChange(daily);
    return {
      type,
      latest: latestRow ? { value: Number(latestRow.value), date: latestRow.log_date } : null,
      change: change ? change.changeKg : null,
      daily,
    };
  });
  return { range, measurements, entries: [...rows].reverse() };
}

// ---------------------------------------------------------------- overview

export interface HealthOverview {
  sleep: SleepHistory;
  water: WaterHistory;
  weight: WeightHistory;
  mood: MoodHistory;
  activity: ActivityHistory;
  vitals: VitalsHistory;
  body: BodyHistory;
}

/** Everything the Health hub shows, for one range. */
export async function getHealthOverview(client: LifeosClient, days: number): Promise<HealthOverview> {
  const [sleep, water, weight, mood, activity, vitals, body] = await Promise.all([
    getSleepHistory(client, days),
    getWaterHistory(client, days),
    getWeightHistory(client, days),
    getMoodHistory(client, days),
    getActivityHistory(client, days),
    getVitalsHistory(client, days),
    getBodyHistory(client, days),
  ]);
  return { sleep, water, weight, mood, activity, vitals, body };
}

/**
 * After a backdated entry, refreshes the measured fields of that day's
 * summary from the raw logs. The score is left as it was: it is only
 * computed for today, when habits and targets are known.
 */
export async function refreshPastSummary(client: LifeosClient, userId: string, date: string) {
  const [waterR, sleepR, moodR, stepsR, workoutsR, exerciseR] = await Promise.all([
    client.from("water_logs").select("amount_ml").eq("log_date", date),
    client.from("sleep_logs").select("duration_minutes, is_nap").eq("sleep_date", date),
    client.from("mood_logs").select("mood").eq("log_date", date).maybeSingle(),
    client.from("health_metrics").select("value").eq("metric_type", "steps").eq("log_date", date).order("value", { ascending: false }).limit(1),
    client.from("workout_logs").select("duration_minutes").eq("log_date", date),
    client.from("health_metrics").select("value").eq("metric_type", "exercise_minutes").eq("log_date", date),
  ]);
  const workouts = check(workoutsR);
  const exerciseMetrics = check(exerciseR);
  const water = check(waterR);
  const sleep = check(sleepR).filter((s) => !s.is_nap && s.duration_minutes !== null);
  const mood = moodR.error ? null : moodR.data;
  const steps = check(stepsR)[0]?.value ?? null;
  const fields = {
    water_ml: water.length ? water.reduce((a, b) => a + b.amount_ml, 0) : null,
    sleep_minutes: sleep.length ? sleep.reduce((a, b) => a + (b.duration_minutes ?? 0), 0) : null,
    mood: mood?.mood ?? null,
    steps: steps === null ? null : Math.round(steps),
    exercise_minutes:
      workouts.length || exerciseMetrics.length
        ? workouts.reduce((a, b) => a + b.duration_minutes, 0) + exerciseMetrics.reduce((a, b) => a + Number(b.value), 0)
        : null,
  };
  if (Object.values(fields).every((v) => v === null)) {
    // Nothing measured that day: clear an existing summary's fields, but don't create an empty row.
    check(await client.from("daily_summaries").update(fields).eq("user_id", userId).eq("summary_date", date));
    return;
  }
  check(await client.from("daily_summaries").upsert({ user_id: userId, summary_date: date, ...fields }, { onConflict: "user_id,summary_date" }));
}
