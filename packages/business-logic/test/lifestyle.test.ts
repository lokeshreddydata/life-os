import { describe, expect, it } from "vitest";
import {
  daysLeft,
  disciplineSafetyNote,
  disciplineStreak,
  journalStreak,
  longestAbstinence,
  macroSplit,
  nutritionTotals,
  setbackMessage,
  suggestedGoalProgress,
  weeklyTotals,
} from "../src";

describe("nutrition", () => {
  it("keeps unknown calories null instead of zero", () => {
    const t = nutritionTotals([
      { log_date: "2026-12-15", calories: null, protein_g: null, carbs_g: null, fat_g: null },
      { log_date: "2026-12-15", calories: null, protein_g: 20, carbs_g: null, fat_g: null },
    ]);
    expect(t.calories).toBeNull();
    expect(t.protein).toBe(20);
    expect(t.mealsWithoutCalories).toBe(2);
  });
  it("sums known values and reports gaps", () => {
    const t = nutritionTotals([
      { log_date: "2026-12-15", calories: 500, protein_g: 30, carbs_g: 50, fat_g: 20 },
      { log_date: "2026-12-15", calories: null, protein_g: null, carbs_g: null, fat_g: null },
      { log_date: "2026-12-15", calories: 300, protein_g: 10, carbs_g: 40, fat_g: 10 },
    ]);
    expect(t).toMatchObject({ meals: 3, calories: 800, protein: 40, carbs: 90, fat: 30, mealsWithoutCalories: 1 });
    expect(macroSplit(t)).toEqual({ protein: 20, carbs: 46, fat: 34 });
    expect(macroSplit({ protein: 10, carbs: null, fat: 5 })).toBeNull();
  });
});

describe("discipline", () => {
  const abstain = { goal_mode: "abstain" as const, daily_limit: null, started_on: "2026-12-01" };
  it("counts abstinence days from the start or the last setback", () => {
    expect(disciplineStreak(abstain, [], "2026-12-10")).toBe(10);
    expect(disciplineStreak(abstain, [{ log_date: "2026-12-05", quantity: 2, is_relapse: true }], "2026-12-10")).toBe(5);
    expect(disciplineStreak(abstain, [{ log_date: "2026-12-10", quantity: 1, is_relapse: true }], "2026-12-10")).toBe(0);
    // A zero-quantity check-in is not a setback.
    expect(disciplineStreak(abstain, [{ log_date: "2026-12-08", quantity: 0, is_relapse: false }], "2026-12-10")).toBe(10);
  });
  it("finds the longest run", () => {
    const logs = [{ log_date: "2026-12-04", quantity: 1, is_relapse: true }, { log_date: "2026-12-06", quantity: 1, is_relapse: true }];
    expect(longestAbstinence(abstain, logs, "2026-12-08")).toBe(3); // Dec 1-3
    expect(longestAbstinence(abstain, logs, "2026-12-12")).toBe(6); // Dec 7-12
  });
  it("reduce mode needs logged days within the limit; unlogged days end the run", () => {
    const reduce = { goal_mode: "reduce" as const, daily_limit: 2, started_on: "2026-12-01" };
    const logs = [
      { log_date: "2026-12-07", quantity: 4, is_relapse: false },
      { log_date: "2026-12-08", quantity: 1, is_relapse: false },
      { log_date: "2026-12-09", quantity: 1, is_relapse: false },
      { log_date: "2026-12-09", quantity: 1, is_relapse: false },
    ];
    expect(disciplineStreak(reduce, logs, "2026-12-09")).toBe(2);
    expect(disciplineStreak(reduce, logs, "2026-12-10")).toBe(2); // today not logged yet
    expect(disciplineStreak(reduce, logs, "2026-12-11")).toBe(0); // yesterday not logged
    expect(disciplineStreak({ ...reduce, goal_mode: "track" }, logs, "2026-12-09")).toBeNull();
  });
  it("totals by week with null for empty weeks", () => {
    const w = weeklyTotals([{ log_date: "2026-12-14", quantity: 3, is_relapse: false }, { log_date: "2026-12-15", quantity: 2, is_relapse: false }], "2026-12-15", 3);
    expect(w.map((x) => x.total)).toEqual([null, null, 5]);
  });
  it("uses supportive language and safety notes", () => {
    expect(setbackMessage(12)).toContain("12 days");
    expect(setbackMessage(1)).not.toMatch(/fail|bad|shame/i);
    expect(disciplineSafetyNote("alcohol")).toMatch(/doctor/);
    expect(disciplineSafetyNote("screen_time")).toBeNull();
  });
});

describe("goals and journal", () => {
  it("computes days left and suggested progress", () => {
    expect(daysLeft("2026-12-20", "2026-12-15")).toBe(5);
    expect(daysLeft("2026-12-10", "2026-12-15")).toBe(-5);
    expect(daysLeft(null, "2026-12-15")).toBeNull();
    expect(suggestedGoalProgress([80, null, 60], { done: 1, total: 4 })).toBe(48); // (70 + 25) / 2
    expect(suggestedGoalProgress([], { done: 0, total: 0 })).toBeNull();
  });
  it("counts journaling streaks", () => {
    expect(journalStreak(["2026-12-13", "2026-12-14", "2026-12-15"], "2026-12-15")).toBe(3);
    expect(journalStreak(["2026-12-13", "2026-12-14"], "2026-12-15")).toBe(2);
    expect(journalStreak(["2026-12-12"], "2026-12-15")).toBe(0);
  });
});
