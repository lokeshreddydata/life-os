import { describe, expect, it } from "vitest";
import { describeReminder, inQuietHours, mapHealthConnect, planNotifications, reminderTimes, type ReminderLike } from "../src";

const TZ = "Asia/Kolkata";
// 2026-12-16 is a Wednesday. 06:00 local = 00:30 UTC.
const now = new Date("2026-12-16T00:30:00Z");
const rem = (o: Partial<ReminderLike> = {}): ReminderLike => ({
  id: "r1",
  reminder_type: "water",
  title: "Water",
  time_of_day: "09:00:00",
  days_of_week: [1, 2, 3, 4, 5, 6, 7],
  repeat_every_minutes: null,
  end_time: null,
  is_enabled: true,
  ...o,
});
const prefs = { quiet_hours_start: null, quiet_hours_end: null, max_per_day: 10 };

describe("quiet hours", () => {
  it("handles windows that cross midnight", () => {
    expect(inQuietHours("23:30", "22:00", "07:00")).toBe(true);
    expect(inQuietHours("06:59", "22:00", "07:00")).toBe(true);
    expect(inQuietHours("07:00", "22:00", "07:00")).toBe(false);
    expect(inQuietHours("12:00", "13:00", "14:00")).toBe(false);
    expect(inQuietHours("13:30", "13:00", "14:00")).toBe(true);
    expect(inQuietHours("13:30", null, "14:00")).toBe(false);
  });
});

describe("reminder times", () => {
  it("repeats until the end time", () => {
    expect(reminderTimes({ time_of_day: "09:00:00", repeat_every_minutes: 120, end_time: "15:30:00" })).toEqual(["09:00", "11:00", "13:00", "15:00"]);
    expect(reminderTimes({ time_of_day: "09:00", repeat_every_minutes: null, end_time: null })).toEqual(["09:00"]);
  });
  it("describes schedules", () => {
    expect(describeReminder(rem())).toBe("Every day at 09:00");
    expect(describeReminder(rem({ days_of_week: [1, 2, 3, 4, 5] }))).toBe("Weekdays at 09:00");
    expect(describeReminder(rem({ days_of_week: [3, 1], repeat_every_minutes: 60, end_time: "17:00:00" }))).toBe("Mon, Wed, every 60 min 09:00–17:00");
  });
});

describe("planNotifications", () => {
  it("schedules local times in the user's timezone, skipping the past", () => {
    const plan = planNotifications({ reminders: [rem({ time_of_day: "05:00" }), rem({ id: "r2", time_of_day: "09:00" })], habits: [], prefs, tz: TZ, now, days: 1 });
    expect(plan.map((p) => p.key)).toEqual(["reminder:r2:2026-12-16T09:00"]);
    expect(plan[0]!.at.toISOString()).toBe("2026-12-16T03:30:00.000Z");
  });
  it("respects weekdays, quiet hours, disabled reminders and the daily maximum", () => {
    const plan = planNotifications({
      reminders: [
        rem({ days_of_week: [3] }), // Wednesday only
        rem({ id: "late", time_of_day: "23:00" }),
        rem({ id: "off", is_enabled: false }),
        rem({ id: "rep", time_of_day: "10:00", repeat_every_minutes: 60, end_time: "20:00" }),
      ],
      habits: [],
      prefs: { quiet_hours_start: "22:00", quiet_hours_end: "07:00", max_per_day: 3 },
      tz: TZ,
      now,
      days: 2,
    });
    expect(plan.filter((p) => p.date === "2026-12-16").map((p) => p.time)).toEqual(["09:00", "10:00", "11:00"]);
    expect(plan.some((p) => p.sourceId === "late" || p.sourceId === "off")).toBe(false);
    expect(plan.filter((p) => p.date === "2026-12-17").map((p) => p.time)).toEqual(["10:00", "11:00", "12:00"]);
  });
  it("max 0 means none, and the overall limit applies", () => {
    expect(planNotifications({ reminders: [rem()], habits: [], prefs: { ...prefs, max_per_day: 0 }, tz: TZ, now })).toEqual([]);
    const many = planNotifications({ reminders: [rem({ time_of_day: "07:00", repeat_every_minutes: 15, end_time: "21:00" })], habits: [], prefs: { ...prefs, max_per_day: 48 }, tz: TZ, now, limit: 60 });
    expect(many).toHaveLength(60);
  });
  it("habit reminders follow the habit's schedule and skip today once logged", () => {
    const habit = { id: "h1", name: "Read", reminder_enabled: true, reminder_time: "20:00:00", frequency: "weekdays", weekdays: [3, 4], times_per_week: null, interval_days: null, start_date: "2026-01-01" };
    const plan = planNotifications({ reminders: [], habits: [habit], prefs, tz: TZ, now, days: 7 });
    expect(plan.map((p) => p.date)).toEqual(["2026-12-16", "2026-12-17"]);
    const logged = planNotifications({ reminders: [], habits: [habit], prefs, tz: TZ, now, days: 7, loggedToday: new Set(["h1"]) });
    expect(logged.map((p) => p.date)).toEqual(["2026-12-17"]);
    expect(planNotifications({ reminders: [], habits: [{ ...habit, is_archived: true }], prefs, tz: TZ, now })).toEqual([]);
  });
});

describe("mapHealthConnect", () => {
  it("totals steps per local day and keys them by total", () => {
    const r = mapHealthConnect(
      {
        steps: [
          { startTime: "2026-12-15T19:00:00Z", endTime: "2026-12-15T19:30:00Z", count: 1000 }, // 00:30 on the 16th in India
          { startTime: "2026-12-16T03:00:00Z", endTime: "2026-12-16T04:00:00Z", count: 2500 },
          { startTime: "2026-12-15T10:00:00Z", endTime: "2026-12-15T11:00:00Z", count: 400 },
        ],
      },
      TZ,
    );
    expect(r.metrics).toEqual([
      { metric_type: "steps", value: 3500, measured_at: "2026-12-16T04:00:00Z", log_date: "2026-12-16", external_id: "steps:2026-12-16:3500" },
      { metric_type: "steps", value: 400, measured_at: "2026-12-15T11:00:00Z", log_date: "2026-12-15", external_id: "steps:2026-12-15:400" },
    ]);
  });
  it("maps sleep, weight, heart rate and workouts and drops implausible or id-less records", () => {
    const r = mapHealthConnect(
      {
        sleep: [
          { startTime: "2026-12-15T17:00:00Z", endTime: "2026-12-16T00:30:00Z", metadata: { id: "s1" } },
          { startTime: "2026-12-16T08:00:00Z", endTime: "2026-12-16T08:40:00Z", metadata: { id: "s2" } },
          { startTime: "2026-12-16T08:00:00Z", endTime: "2026-12-16T07:00:00Z", metadata: { id: "bad" } },
        ],
        weight: [{ time: "2026-12-16T02:00:00Z", weight: { inKilograms: 72.456 }, metadata: { id: "w1" } }, { time: "2026-12-16T02:00:00Z", weight: { inKilograms: 5 }, metadata: { id: "w2" } }],
        restingHeartRate: [{ time: "2026-12-16T02:00:00Z", beatsPerMinute: 58.4, metadata: { id: "hr1" } }, { time: "2026-12-16T02:00:00Z", beatsPerMinute: 60 }],
        exercise: [{ startTime: "2026-12-16T01:00:00Z", endTime: "2026-12-16T01:45:00Z", exerciseType: 56, metadata: { id: "e1" } }],
      },
      TZ,
    );
    expect(r.sleep).toEqual([
      { bedtime: "2026-12-15T17:00:00Z", wake_time: "2026-12-16T00:30:00Z", sleep_date: "2026-12-16", is_nap: false, external_id: "s1" },
      { bedtime: "2026-12-16T08:00:00Z", wake_time: "2026-12-16T08:40:00Z", sleep_date: "2026-12-16", is_nap: true, external_id: "s2" },
    ]);
    expect(r.metrics.map((m) => [m.metric_type, m.value, m.external_id])).toEqual([
      ["weight_kg", 72.46, "w1"],
      ["resting_heart_rate_bpm", 58, "hr1"],
    ]);
    expect(r.workouts).toEqual([{ workout_type: "Running", duration_minutes: 45, started_at: "2026-12-16T01:00:00Z", log_date: "2026-12-16", external_id: "e1" }]);
  });
});
