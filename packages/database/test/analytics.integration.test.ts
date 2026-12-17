/**
 * Phase 4 (analytics, reports, CSV rows, health records) against a running Supabase.
 *   pnpm db:start && pnpm test:integration
 */
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@lifeos/types";
import { addDays, presetRange, resolveAnalyticsRange } from "@lifeos/business-logic";
import { describe, expect, it } from "vitest";
import {
  addHealthMetric,
  addWater,
  completeOnboarding,
  createHabit,
  deleteRecord,
  downloadRecordFile,
  getAnalytics,
  getExportRows,
  getPeriodReport,
  getRecord,
  listRecords,
  recordSignedUrl,
  setHabitLog,
  uploadRecord,
} from "../src";

const url = process.env.SUPABASE_URL;
const anon = process.env.SUPABASE_ANON_KEY;
const TZ = "Asia/Kolkata";

async function user(name: string) {
  const client = createClient<Database>(url!, anon!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.signUp({ email: `${name}-${crypto.randomUUID().slice(0, 8)}@example.com`, password: "correct-horse-battery" });
  if (error) throw error;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
  await completeOnboarding(
    client,
    { displayName: name, unitSystem: "metric", timezone: TZ, heightCm: null, weightKg: null, sleepTargetMinutes: 480, waterTargetMl: 2000, stepTarget: null, exerciseTargetMinutes: null, fitnessGoals: [], starterHabits: [] },
    today,
  );
  return { client, today, userId: data.user!.id };
}

describe.skipIf(!url || !anon)("analytics and records (live Supabase)", () => {
  it("analytics: long ranges read every row, gaps stay null, previous period compared", async () => {
    const { client, today, userId } = await user("stats");
    // 1,100 water entries over 275 days: more than one PostgREST page.
    const rows = Array.from({ length: 1100 }, (_, i) => ({ user_id: userId, amount_ml: 500, log_date: addDays(today, -(i % 275)) }));
    expect((await client.from("water_logs").insert(rows)).error).toBeNull();
    await addHealthMetric(client, { metricType: "weight_kg", value: 80, logDate: addDays(today, -400) });
    await addHealthMetric(client, { metricType: "weight_kg", value: 78, logDate: today });

    const a = await getAnalytics(client, presetRange("1y", today));
    const water = a.metrics.find((m) => m.key === "water")!;
    expect(water.stats.loggedDays).toBe(275);
    expect(water.stats.average).toBe(2000); // 4 entries x 500 ml per logged day
    expect(water.previousStats.loggedDays).toBe(0);
    expect(water.comparison.change).toBeNull();
    expect(a.range.bucket).toBe("week");
    expect(water.chart.length).toBeLessThanOrEqual(54);
    const weight = a.metrics.find((m) => m.key === "weight")!;
    expect(weight.stats.loggedDays).toBe(1);
    expect(weight.previousStats.average).toBe(80);
    expect(weight.comparison.change).toBe(-2);
    // Nothing logged: no data, not zero.
    const steps = a.metrics.find((m) => m.key === "steps")!;
    expect(steps.stats.average).toBeNull();
    expect(steps.points.every((p) => p.value === null)).toBe(true);
  });

  it("habit completion is null on days without check-ins; CSV rows keep gaps empty", async () => {
    const { client, today } = await user("habitstats");
    const habit = await createHabit(client, { name: "Read", category: "learning", frequency: "daily", weekdays: [], reminderEnabled: false, startDate: addDays(today, -10) }, addDays(today, -10));
    await setHabitLog(client, { habitId: habit.id, logDate: addDays(today, -2), status: "completed" });
    await setHabitLog(client, { habitId: habit.id, logDate: addDays(today, -1), status: "skipped" });
    const { range } = resolveAnalyticsRange({ range: "7d" }, today);
    const a = await getAnalytics(client, range);
    const habits = a.metrics.find((m) => m.key === "habits")!;
    expect(habits.points.find((p) => p.date === addDays(today, -2))!.value).toBe(100);
    expect(habits.points.find((p) => p.date === addDays(today, -1))!.value).toBeNull(); // skipped only: excused
    expect(habits.points.find((p) => p.date === addDays(today, -3))!.value).toBeNull(); // no check-in
    await addWater(client, 750, addDays(today, -2));
    const csv = await getExportRows(client, addDays(today, -3), addDays(today, -2));
    expect(csv.header[0]).toBe("date");
    expect(csv.rows).toEqual([
      [addDays(today, -3), null, null, null, null, null, null, null, null, null, null],
      [addDays(today, -2), null, 100, null, 750, null, null, null, null, null, null],
    ]);
  });

  it("weekly report: totals, habits and supportive highlights", async () => {
    const { client, today } = await user("report");
    const { userId } = { userId: (await client.auth.getUser()).data.user!.id };
    expect((await client.from("workout_logs").insert({ user_id: userId, workout_type: "walk", duration_minutes: 30, log_date: today })).error).toBeNull();
    const r = await getPeriodReport(client, "week");
    expect(r.from <= today && today <= r.to).toBe(true);
    expect(r.workouts).toEqual({ count: 1, minutes: 30 });
    expect(r.journalEntries).toBe(0);
    expect(r.highlights.length).toBeGreaterThan(0);
    expect(r.highlights.join(" ")).not.toMatch(/fail|bad|lazy/i);
  });

  it("records: private upload, search, download, isolation and delete", async () => {
    const a = await user("rec-a");
    const b = await user("rec-b");
    const pdf = new TextEncoder().encode("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
    const rec = await uploadRecord(a.client, { bytes: pdf, name: "CBC Dec.pdf" }, { title: "Complete blood count", category: "blood_test", recordDate: a.today, tags: ["cbc", "2026"], notes: "Fasting" });
    expect(rec.mime_type).toBe("application/pdf");
    expect(rec.storage_path.startsWith(`${a.userId}/`)).toBe(true);
    await expect(uploadRecord(a.client, { bytes: new TextEncoder().encode("MZ\x90\x00binary"), name: "x.pdf" }, { title: "Bad", category: "other", tags: [] })).rejects.toThrow(/PDF, JPEG/);

    expect((await listRecords(a.client, { search: "blood" })).records).toHaveLength(1);
    expect((await listRecords(a.client, { search: "cbc" })).records).toHaveLength(1);
    expect((await listRecords(a.client, { search: "100%_" })).records).toHaveLength(0);
    expect((await listRecords(a.client, { category: "scan" })).records).toHaveLength(0);
    const blob = await downloadRecordFile(a.client, rec);
    expect(new Uint8Array(await blob.arrayBuffer())).toEqual(pdf);
    const signed = await recordSignedUrl(a.client, rec);
    expect((await fetch(signed)).status).toBe(200);

    // Another user can't see the row or read the file, even with its path.
    expect(await getRecord(b.client, rec.id)).toBeNull();
    expect((await b.client.storage.from("health-records").download(rec.storage_path)).error).not.toBeNull();
    expect((await b.client.storage.from("health-records").upload(`${a.userId}/evil.txt`, new TextEncoder().encode("x"), { contentType: "text/plain" })).error).not.toBeNull();
    // The bucket is not public.
    expect((await fetch(`${url}/storage/v1/object/public/health-records/${rec.storage_path}`)).status).toBeGreaterThanOrEqual(400);

    await deleteRecord(a.client, rec.id);
    expect(await getRecord(a.client, rec.id)).toBeNull();
    expect((await a.client.storage.from("health-records").download(rec.storage_path)).error).not.toBeNull();
  });
});
