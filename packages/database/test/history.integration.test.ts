/**
 * Phase 2 history queries against a running Supabase (local by default).
 *   pnpm db:start && pnpm test:integration
 */
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@lifeos/types";
import { addDays } from "@lifeos/business-logic";
import { describe, expect, it } from "vitest";
import {
  addHealthMetric,
  addWater,
  completeOnboarding,
  deleteWaterLog,
  addWorkout,
  getActivityHistory,
  getBodyHistory,
  getVitalsHistory,
  getHealthOverview,
  getSleepHistory,
  getWaterHistory,
  getWeightHistory,
  logSleep,
  refreshPastSummary,
  upsertMood,
} from "../src";

const url = process.env.SUPABASE_URL;
const anon = process.env.SUPABASE_ANON_KEY;
const TZ = "Asia/Kolkata";

async function onboardedUser(name: string) {
  const client = createClient<Database>(url!, anon!, { auth: { persistSession: false, autoRefreshToken: false } });
  const email = `${name}-${crypto.randomUUID().slice(0, 8)}@example.com`;
  const { data, error } = await client.auth.signUp({ email, password: "correct-horse-battery" });
  if (error) throw error;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
  await completeOnboarding(
    client,
    {
      displayName: name,
      unitSystem: "metric",
      timezone: TZ,
      heightCm: 170,
      weightKg: null,
      sleepTargetMinutes: 480,
      waterTargetMl: 2000,
      stepTarget: null,
      exerciseTargetMinutes: null,
      fitnessGoals: [],
      starterHabits: [],
    },
    today,
  );
  return { client, userId: data.user!.id, today };
}

describe.skipIf(!url || !anon)("health history (live Supabase)", () => {
  it("a new account has empty series: nulls, not zeros", async () => {
    const { client } = await onboardedUser("empty");
    const o = await getHealthOverview(client, 7);
    for (const series of [o.sleep.duration, o.water.daily, o.weight.daily, o.mood.mood]) {
      expect(series).toHaveLength(7);
      expect(series.every((p) => p.value === null)).toBe(true);
    }
    expect(o.water.stats.average).toBeNull();
    expect(o.weight.latest).toBeNull();
    expect(o.sleep.consistency).toBeNull();
  });

  it("builds per-day series, stats and target counts from entries", async () => {
    const { client, today } = await onboardedUser("history");
    await addWater(client, 1500, addDays(today, -2));
    await addWater(client, 1000, today);
    await addWater(client, 1000, today);
    await logSleep(client, { wakeDate: today, bedtime: "23:00", wakeTime: "07:00", quality: 4 }, TZ);
    await logSleep(client, { wakeDate: addDays(today, -1), bedtime: "00:30", wakeTime: "06:30" }, TZ);
    await addHealthMetric(client, { metricType: "weight_kg", value: 80, unit: "kg", logDate: addDays(today, -8) });
    await addHealthMetric(client, { metricType: "weight_kg", value: 79, unit: "kg", logDate: today });

    const water = await getWaterHistory(client, 7);
    expect(water.daily.map((p) => p.value)).toEqual([null, null, null, null, 1500, null, 2000]);
    expect(water.stats.average).toBe(1750);
    expect(water.target).toEqual({ met: 1, logged: 2 });
    expect(water.todayTotalMl).toBe(2000);
    expect(water.today).toHaveLength(2);

    const sleep = await getSleepHistory(client, 7);
    expect(sleep.stats.loggedDays).toBe(2);
    expect(sleep.stats.average).toBe(420); // (480 + 360) / 2
    expect(sleep.target).toEqual({ met: 1, logged: 2 });
    expect(sleep.averageQuality).toBe(4);
    expect(Math.round(sleep.averageBedtime!)).toBe(345); // 23:00 and 00:30 → 23:45

    // 7-day range excludes the measurement 8 days ago; 30-day includes it.
    const week = await getWeightHistory(client, 7);
    expect(week.change).toBeNull();
    expect(week.latest?.kg).toBe(79);
    const month = await getWeightHistory(client, 30);
    expect(month.change?.changeKg).toBe(-1);
    expect(month.latest?.bmi).toBeCloseTo(27.3, 1);
  });

  it("backdated entries refresh that day's summary without inventing a score", async () => {
    const { client, userId, today } = await onboardedUser("backfill");
    const day = addDays(today, -3);
    const w = await addWater(client, 600, day);
    await upsertMood(client, { logDate: day, mood: 4 });
    await refreshPastSummary(client, userId, day);
    const { data } = await client.from("daily_summaries").select("*").eq("summary_date", day).single();
    expect(data).toMatchObject({ water_ml: 600, mood: 4, sleep_minutes: null, score: null });

    await deleteWaterLog(client, w.id);
    await refreshPastSummary(client, userId, day);
    const after = await client.from("daily_summaries").select("water_ml").eq("summary_date", day).single();
    expect(after.data?.water_ml).toBeNull();

    // A day with nothing measured gets no empty summary row.
    await refreshPastSummary(client, userId, addDays(today, -5));
    const none = await client.from("daily_summaries").select("id").eq("summary_date", addDays(today, -5));
    expect(none.data).toEqual([]);
  });

  it("users never see or delete each other's entries", async () => {
    const a = await onboardedUser("owner");
    const b = await onboardedUser("other");
    const entry = await addWater(a.client, 300, a.today);
    expect((await getWaterHistory(b.client, 7)).stats.loggedDays).toBe(0);
    await deleteWaterLog(b.client, entry.id); // RLS: affects 0 rows
    expect((await getWaterHistory(a.client, 7)).todayTotalMl).toBe(300);
  });

  it("activity, vitals and body series", async () => {
    const { client, userId, today } = await onboardedUser("vitals");
    await addHealthMetric(client, { metricType: "steps", value: 3000, logDate: today });
    await addHealthMetric(client, { metricType: "steps", value: 9000, logDate: today });
    await addWorkout(client, { workoutType: "Run", durationMinutes: 30, logDate: today });
    await addHealthMetric(client, { metricType: "exercise_minutes", value: 15, logDate: today });
    const a = await getActivityHistory(client, 7);
    expect(a.steps.at(-1)?.value).toBe(9000);
    expect(a.exercise.at(-1)?.value).toBe(45);
    expect(a.steps.slice(0, -1).every((p) => p.value === null)).toBe(true);
    expect(a.totalExerciseMinutes).toBe(45);

    await addHealthMetric(client, { metricType: "blood_pressure_mmhg", value: 120, valueSecondary: 80, logDate: today });
    await addHealthMetric(client, { metricType: "blood_pressure_mmhg", value: 130, valueSecondary: 84, logDate: today });
    await addHealthMetric(client, { metricType: "resting_heart_rate_bpm", value: 60, logDate: addDays(today, -1) });
    const v = await getVitalsHistory(client, 7);
    expect(v.systolic.at(-1)?.value).toBe(125);
    expect(v.diastolic.at(-1)?.value).toBe(82);
    expect(Number(v.latestBloodPressure?.value)).toBe(130);
    expect(v.heartRate.at(-2)?.value).toBe(60);
    expect(v.heartRate.at(-1)?.value).toBeNull();
    // Blood pressure without a diastolic value is rejected by the database.
    await expect(addHealthMetric(client, { metricType: "blood_pressure_mmhg", value: 120, logDate: today })).rejects.toThrow();

    await addHealthMetric(client, { metricType: "waist_cm", value: 85, logDate: addDays(today, -20) });
    await addHealthMetric(client, { metricType: "waist_cm", value: 83, logDate: today });
    const b = await getBodyHistory(client, 30);
    const waist = b.measurements.find((m) => m.type === "waist_cm")!;
    expect(waist.change).toBe(-2);
    expect(waist.latest).toEqual({ value: 83, date: today });
    expect(b.measurements.find((m) => m.type === "neck_cm")!.latest).toBeNull();

    // Backdated exercise lands in that day's summary.
    const past = addDays(today, -3);
    await addWorkout(client, { workoutType: "Swim", durationMinutes: 40, logDate: past });
    await refreshPastSummary(client, userId, past);
    const { data } = await client.from("daily_summaries").select("exercise_minutes, score").eq("summary_date", past).single();
    expect(data).toEqual({ exercise_minutes: 40, score: null });
  });
});
