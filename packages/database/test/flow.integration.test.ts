/**
 * End-to-end data flow against a running Supabase (local by default).
 * Requires SUPABASE_URL and SUPABASE_ANON_KEY (see .env.example).
 *   pnpm db:start && pnpm test:integration
 */
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@lifeos/types";
import { describe, expect, it } from "vitest";
import {
  addHealthMetric,
  addWater,
  completeOnboarding,
  createHabit,
  getDashboardData,
  listHabits,
  logSleep,
  saveDailySummary,
  setHabitLog,
  upsertMood,
} from "../src";

const url = process.env.SUPABASE_URL;
const anon = process.env.SUPABASE_ANON_KEY;

const newClient = () =>
  createClient<Database>(url!, anon!, { auth: { persistSession: false, autoRefreshToken: false } });

async function newUser(name: string) {
  const client = newClient();
  const email = `${name}-${crypto.randomUUID().slice(0, 8)}@example.com`;
  const { error } = await client.auth.signUp({ email, password: "correct-horse-battery", options: { data: { display_name: name } } });
  if (error) throw error;
  return client;
}

describe.skipIf(!url || !anon)("LIFEOS data flow (live Supabase)", () => {
  it("new account starts empty: no fake numbers", async () => {
    const c = await newUser("fresh");
    const d = await getDashboardData(c);
    expect(d?.isEmpty).toBe(true);
    expect(d?.score.score).toBeNull();
    expect(d?.weight.latestKg).toBeNull();
    expect(d?.habits.totalActive).toBe(0);
  });

  it("onboarding → habits → logs → dashboard score", async () => {
    const c = await newUser("Robin");
    const now = new Date();
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);
    await completeOnboarding(
      c,
      {
        displayName: "Robin",
        unitSystem: "metric",
        timezone: "Asia/Kolkata",
        heightCm: 175,
        weightKg: 70,
        sleepTargetMinutes: 480,
        waterTargetMl: 2000,
        stepTarget: 8000,
        exerciseTargetMinutes: 30,
        fitnessGoals: ["Build strength"],
        starterHabits: ["Drink water", "Read 10 pages"],
      },
      today,
    );
    const habits = await listHabits(c);
    expect(habits.map((h) => h.name).sort()).toEqual(["Drink water", "Read 10 pages"]);

    const walk = await createHabit(c, { name: "Evening walk", category: "fitness", frequency: "daily", weekdays: [], reminderEnabled: false }, today);
    await setHabitLog(c, { habitId: walk.id, logDate: today, status: "completed" });
    // Second log for the same habit/date updates instead of duplicating.
    await setHabitLog(c, { habitId: walk.id, logDate: today, status: "partial" });
    const drink = habits.find((h) => h.name === "Drink water")!;
    await setHabitLog(c, { habitId: drink.id, logDate: today, status: "skipped" });

    await addWater(c, 500, today);
    await addWater(c, 500, today);
    await logSleep(c, { wakeDate: today, bedtime: "23:00", wakeTime: "07:00", quality: 4 }, "Asia/Kolkata");
    await upsertMood(c, { logDate: today, mood: 4, energy: 3, stress: 2 });
    await addHealthMetric(c, { metricType: "steps", value: 4000, logDate: today });

    const d = (await getDashboardData(c, now))!;
    expect(d.isEmpty).toBe(false);
    expect(d.weight.latestKg).toBe(70);
    expect(d.bmi.value).toBe(22.9);
    expect(d.waterMl).toBe(1000);
    expect(d.sleep.minutes).toBe(480);
    expect(d.steps).toBe(4000);
    expect(d.habits.due).toHaveLength(3);
    // walk partial (0.5) + read pending (0) over 2 countable (drink skipped) = 25%
    expect(d.habits.completionRate).toBe(25);
    expect(d.score.score).not.toBeNull();
    expect(d.score.categories.find((x) => x.key === "sleep")?.eligible).toBe(true);
    expect(d.week).toHaveLength(7);

    await saveDailySummary(c, d);
    const { data: summary } = await c.from("daily_summaries").select("score").eq("summary_date", today).single();
    expect(summary?.score).toBe(d.score.score);
  });

  it("users cannot read each other's data through the API", async () => {
    const a = await newUser("alpha");
    const b = await newUser("beta");
    const today = new Date().toISOString().slice(0, 10);
    await addWater(a, 250, today);
    const { data } = await b.from("water_logs").select("*");
    expect(data).toEqual([]);
    const anon = newClient();
    const { data: anonRows, error } = await anon.from("profiles").select("*");
    expect(anonRows ?? []).toEqual([]);
    expect(error).not.toBeNull();
  });
});
