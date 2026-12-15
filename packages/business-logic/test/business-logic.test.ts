import { describe, expect, it } from "vitest";
import {
  addDays,
  buildDailyBriefing,
  buildSleepWindow,
  calculateBmi,
  bmiBand,
  computeDailyScore,
  currentStreak,
  dayCompletion,
  greetingFor,
  isHabitDueOn,
  isHabitScheduledOn,
  isISODate,
  isoWeekday,
  localDate,
  sleepDurationMinutes,
  zonedTimeToUtc,
  type DailyScoreInput,
  type HabitSchedule,
} from "../src";

const daily: HabitSchedule = { frequency: "daily", weekdays: [], times_per_week: null, interval_days: null, start_date: "2026-12-01" };

describe("dates", () => {
  it("computes local dates per timezone", () => {
    const at = new Date("2026-12-15T20:00:00Z");
    expect(localDate("UTC", at)).toBe("2026-12-15");
    expect(localDate("Asia/Kolkata", at)).toBe("2026-12-16"); // 01:30 next day
    expect(localDate("America/Los_Angeles", at)).toBe("2026-12-15");
  });
  it("handles weekdays and date maths", () => {
    expect(isoWeekday("2026-12-14")).toBe(1); // Monday
    expect(isoWeekday("2026-12-20")).toBe(7);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(isISODate("2026-02-30")).toBe(false);
  });
  it("converts zoned wall-clock time to UTC, including DST", () => {
    expect(zonedTimeToUtc("2026-12-15", "07:00", "Asia/Kolkata").toISOString()).toBe("2026-12-15T01:30:00.000Z");
    expect(zonedTimeToUtc("2026-07-01", "07:00", "Europe/London").toISOString()).toBe("2026-07-01T06:00:00.000Z");
    expect(zonedTimeToUtc("2026-12-01", "07:00", "Europe/London").toISOString()).toBe("2026-12-01T07:00:00.000Z");
  });
  it("greets by local hour", () => {
    expect(greetingFor(7)).toBe("Good morning");
    expect(greetingFor(13)).toBe("Good afternoon");
    expect(greetingFor(19)).toBe("Good evening");
    expect(greetingFor(2)).toBe("Good night");
  });
});

describe("BMI", () => {
  it("uses kg / m^2", () => {
    expect(calculateBmi(70, 175)).toBe(22.9);
    expect(calculateBmi(0, 175)).toBeNull();
    expect(bmiBand(22.9).band).toBe("healthy");
    expect(bmiBand(31).band).toBe("high");
  });
});

describe("sleep", () => {
  it("supports entries that cross midnight", () => {
    const w = buildSleepWindow("2026-12-15", "23:30", "07:00", "Asia/Kolkata");
    expect(w?.durationMinutes).toBe(450);
    expect(w?.bedtime.toISOString()).toBe("2026-12-14T18:00:00.000Z");
  });
  it("supports after-midnight bedtimes", () => {
    expect(buildSleepWindow("2026-12-15", "01:15", "08:00", "UTC")?.durationMinutes).toBe(405);
  });
  it("rejects invalid ranges", () => {
    expect(sleepDurationMinutes("2026-12-15T08:00:00Z", "2026-12-15T07:00:00Z")).toBeNull();
  });
});

describe("habits", () => {
  it("schedules weekday and custom habits", () => {
    const weekdays: HabitSchedule = { ...daily, frequency: "weekdays", weekdays: [1, 3, 5] };
    expect(isHabitScheduledOn(weekdays, "2026-12-14")).toBe(true);
    expect(isHabitScheduledOn(weekdays, "2026-12-15")).toBe(false);
    const every3: HabitSchedule = { ...daily, frequency: "custom", interval_days: 3 };
    expect(isHabitScheduledOn(every3, "2026-12-04")).toBe(true);
    expect(isHabitScheduledOn(every3, "2026-12-05")).toBe(false);
    expect(isHabitScheduledOn(daily, "2026-11-30")).toBe(false); // before start
  });
  it("weekly habits stop being due once the weekly target is met", () => {
    const weekly: HabitSchedule = { ...daily, frequency: "weekly", times_per_week: 2 };
    const logs = [
      { log_date: "2026-12-14", status: "completed" },
      { log_date: "2026-12-15", status: "completed" },
    ];
    expect(isHabitDueOn(weekly, "2026-12-16", logs)).toBe(false);
    expect(isHabitDueOn(weekly, "2026-12-16", logs.slice(0, 1))).toBe(true);
  });
  it("streaks ignore skipped days and pending today", () => {
    const logs = [
      { log_date: "2026-12-12", status: "completed" },
      { log_date: "2026-12-13", status: "skipped" },
      { log_date: "2026-12-14", status: "partial" },
    ];
    expect(currentStreak(daily, logs, "2026-12-15")).toBe(2);
    expect(currentStreak(daily, [{ log_date: "2026-12-13", status: "completed" }], "2026-12-15")).toBe(0);
  });
  it("does not count skipped or N/A as failures", () => {
    const habits = [
      { ...daily, id: "a" },
      { ...daily, id: "b" },
      { ...daily, id: "c" },
      { ...daily, id: "d" },
    ];
    const logs = new Map([
      ["a", [{ log_date: "2026-12-15", status: "completed" }]],
      ["b", [{ log_date: "2026-12-15", status: "skipped" }]],
      ["c", [{ log_date: "2026-12-15", status: "partial" }]],
    ]);
    const s = dayCompletion(habits, logs, "2026-12-15");
    expect(s).toMatchObject({ due: 4, completed: 1, partial: 1, excused: 1, pending: 1 });
    expect(s.rate).toBe(50); // (1 + 0.5) / 3
  });
});

const empty: DailyScoreInput = {
  habits: null,
  activity: { steps: null, stepTarget: 8000, exerciseMinutes: null, exerciseTarget: 30 },
  sleep: { minutes: null, targetMinutes: 480, quality: null },
  nutrition: { waterMl: null, waterTargetMl: 2500, calories: null, calorieTarget: null, proteinG: null, proteinTargetG: null },
  mental: { mood: null, stress: null, energy: null },
  personal: { due: 0, done: 0 },
};

describe("daily score", () => {
  it("returns null instead of zero when there is no data", () => {
    const s = computeDailyScore(empty);
    expect(s.score).toBeNull();
    expect(s.categories.every((c) => !c.eligible)).toBe(true);
  });
  it("scores only eligible categories", () => {
    const s = computeDailyScore({ ...empty, habits: { countableDue: 4, credit: 3 }, sleep: { minutes: 480, targetMinutes: 480, quality: null } });
    // habits 0.75*30 = 22.5, sleep 1*20 = 20 → 42.5 / 50
    expect(s.available).toBe(50);
    expect(s.score).toBe(85);
  });
  it("does not score habits that are merely pending today", () => {
    const s = computeDailyScore({ ...empty, habits: { countableDue: 3, credit: 0, checkedIn: 0 } });
    expect(s.score).toBeNull();
    expect(s.categories[0]?.explanation).toMatch(/No habit check-ins yet/);
    const started = computeDailyScore({ ...empty, habits: { countableDue: 3, credit: 1, checkedIn: 1 } });
    expect(started.score).toBe(33);
  });
  it("ignores a metric with no target", () => {
    const s = computeDailyScore({ ...empty, activity: { steps: 5000, stepTarget: null, exerciseMinutes: null, exerciseTarget: null } });
    expect(s.score).toBeNull();
  });
  it("respects custom weights", () => {
    const s = computeDailyScore({
      ...empty,
      weights: { habits: 50, sleep: 0 },
      habits: { countableDue: 2, credit: 2 },
      sleep: { minutes: 240, targetMinutes: 480, quality: null },
    });
    expect(s.available).toBe(50);
    expect(s.score).toBe(100);
  });
  it("gives credit for a mood check-in even on a hard day", () => {
    const s = computeDailyScore({ ...empty, mental: { mood: 1, stress: 5, energy: 1 } });
    expect(s.score).toBe(50);
  });
});

describe("briefing", () => {
  it("builds priorities from real data", () => {
    const b = buildDailyBriefing({
      greeting: "Good morning", name: "Sam", pendingHabits: 2, dueHabits: 3, waterMl: 500, waterTargetMl: 2500,
      steps: null, stepTarget: 8000, exerciseMinutes: null, exerciseTarget: null, sleepLogged: true, moodLogged: false,
      tasksDue: 0, tasksDone: 0, activeGoals: 0,
    });
    expect(b.headline).toBe("Good morning, Sam");
    expect(b.priorities).toContain("Complete 2 remaining habits for today.");
    expect(b.priorities).toContain("Reach your hydration target (2000 ml to go).");
  });
});
