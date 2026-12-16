/**
 * Phase 6 (reminders, quiet hours, Health Connect import) against a running Supabase.
 *   pnpm db:start && pnpm test:integration
 */
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@lifeos/types";
import { mapHealthConnect, planNotifications } from "@lifeos/business-logic";
import { reminderSchema } from "@lifeos/validation";
import { describe, expect, it } from "vitest";
import {
  completeOnboarding,
  connectHealthConnect,
  createHabit,
  createReminder,
  deleteHealthConnectData,
  deleteReminder,
  disconnectHealthConnect,
  getDailyMetrics,
  getHealthConnect,
  getNotificationPrefs,
  habitsWithReminders,
  importHealthConnect,
  listReminders,
  setReminderEnabled,
  updateNotificationPrefs,
} from "../src";

const url = process.env.SUPABASE_URL;
const anon = process.env.SUPABASE_ANON_KEY;
const TZ = "Asia/Kolkata";

async function user(name: string) {
  const client = createClient<Database>(url!, anon!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await client.auth.signUp({ email: `${name}-${crypto.randomUUID().slice(0, 8)}@example.com`, password: "correct-horse-battery" });
  if (error) throw error;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
  await completeOnboarding(
    client,
    { displayName: name, unitSystem: "metric", timezone: TZ, heightCm: null, weightKg: null, sleepTargetMinutes: 480, waterTargetMl: 2000, stepTarget: null, exerciseTargetMinutes: null, fitnessGoals: [], starterHabits: [] },
    today,
  );
  return { client, today };
}

describe.skipIf(!url || !anon)("phase 6 (live Supabase)", () => {
  it("reminders, quiet hours and the notification plan", async () => {
    const { client, today } = await user("remind");
    const a = await user("other");
    const water = await createReminder(client, reminderSchema.parse({ reminderType: "water", title: "Water", timeOfDay: "09:00", daysOfWeek: [1, 2, 3, 4, 5, 6, 7], repeatEveryMinutes: 120, endTime: "21:00" }));
    await createReminder(client, reminderSchema.parse({ reminderType: "sleep", title: "Wind down", timeOfDay: "22:30", daysOfWeek: [1, 2, 3, 4, 5] }));
    await createHabit(client, { name: "Read", category: "learning", frequency: "daily", weekdays: [], reminderEnabled: true, reminderTime: "20:00" } as never, today);
    expect((await listReminders(client)).map((r) => r.title)).toEqual(["Water", "Wind down"]);
    expect(await listReminders(a.client)).toEqual([]); // RLS

    // Defaults: notifications off, no quiet hours.
    const before = await getNotificationPrefs(client);
    expect(before).toMatchObject({ push_enabled: false, quiet_hours_start: null, max_per_day: 6 });
    await updateNotificationPrefs(client, { pushEnabled: true, quietHoursStart: "22:00", quietHoursEnd: "07:00", maxPerDay: 4 });
    const prefs = (await getNotificationPrefs(client))!;
    expect(prefs).toMatchObject({ push_enabled: true, quiet_hours_start: "22:00:00", quiet_hours_end: "07:00:00", max_per_day: 4 });

    const plan = planNotifications({ reminders: await listReminders(client), habits: await habitsWithReminders(client), prefs, tz: TZ, now: new Date(), days: 3 });
    expect(plan.length).toBeGreaterThan(0);
    expect(plan.some((p) => p.title === "Wind down")).toBe(false); // inside quiet hours
    expect(plan.some((p) => p.title === "Read")).toBe(true);
    for (const d of new Set(plan.map((p) => p.date))) expect(plan.filter((p) => p.date === d).length).toBeLessThanOrEqual(4);

    await setReminderEnabled(client, water.id, false);
    expect((await listReminders(client)).find((r) => r.id === water.id)?.is_enabled).toBe(false);
    await deleteReminder(client, water.id);
    expect(await listReminders(client)).toHaveLength(1);
    await expect(updateNotificationPrefs(a.client, { pushEnabled: true, quietHoursStart: "22:00", quietHoursEnd: null, maxPerDay: 4 })).rejects.toThrow();
  });

  it("Health Connect: needs consent, skips duplicates, can be disconnected and deleted", async () => {
    const { client, today } = await user("hc");
    const rows = mapHealthConnect(
      {
        steps: [{ startTime: new Date(Date.now() - 3600_000).toISOString(), endTime: new Date().toISOString(), count: 4321 }],
        sleep: [{ startTime: new Date(Date.now() - 9 * 3600_000).toISOString(), endTime: new Date(Date.now() - 1800_000).toISOString(), metadata: { id: "sleep-1" } }],
        weight: [{ time: new Date().toISOString(), weight: { inKilograms: 70.2 }, metadata: { id: "w-1" } }],
      },
      TZ,
    );
    await expect(importHealthConnect(client, rows)).rejects.toMatchObject({ code: "42501" });
    await connectHealthConnect(client, ["Steps", "SleepSession", "Weight"]);
    expect(await importHealthConnect(client, rows)).toEqual({ metrics: 2, sleep: 1, workouts: 0 });
    expect(await importHealthConnect(client, rows)).toEqual({ metrics: 0, sleep: 0, workouts: 0 });
    const hc = await getHealthConnect(client);
    expect(hc).toMatchObject({ status: "connected", scopes: ["Steps", "SleepSession", "Weight"] });
    expect(hc?.last_synced_at).not.toBeNull();

    // A manual entry stays when imported data is deleted.
    const userId = (await client.auth.getUser()).data.user!.id;
    await client.from("health_metrics").insert({ user_id: userId, metric_type: "steps", value: 100, log_date: today, source: "manual" });
    const m = await getDailyMetrics(client, today, today);
    expect(m.steps.at(-1)?.value).toBe(4321); // highest reading of the day

    await disconnectHealthConnect(client);
    await expect(importHealthConnect(client, rows)).rejects.toMatchObject({ code: "42501" });
    await deleteHealthConnectData(client);
    const left = await client.from("health_metrics").select("source");
    expect(left.data).toEqual([{ source: "manual" }]);
    expect((await client.from("sleep_logs").select("id")).data).toEqual([]);
  });
});
