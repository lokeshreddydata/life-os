import { describe, expect, it } from "vitest";
import { compactRows, metricStats, parseQueryRange, validateAnswer, URGENT, type MetricRow } from "../../../supabase/functions/_shared/ai-logic";

const today = "2026-12-16"; // a Wednesday

describe("parseQueryRange", () => {
  it.each([
    ["How did I sleep today?", "2026-12-16", "2026-12-16"],
    ["what about yesterday", "2026-12-15", "2026-12-15"],
    ["How was this week?", "2026-12-14", "2026-12-16"],
    ["Summarise last week", "2026-12-07", "2026-12-13"],
    ["Water this month", "2026-12-01", "2026-12-16"],
    ["How was last month", "2026-11-01", "2026-11-30"],
    ["steps over the past 3 months", "2026-09-18", "2026-12-16"],
    ["last 14 days", "2026-12-03", "2026-12-16"],
    ["in the past two weeks", "2026-12-03", "2026-12-16"],
    ["How was my sleep in November?", "2026-11-01", "2026-11-30"],
    ["What happened in March 2025", "2025-03-01", "2025-03-31"],
    ["since Oct 5", "2026-10-05", "2026-12-16"],
    ["my weight over the last year", "2025-12-17", "2026-12-16"],
    ["How am I doing?", "2026-11-17", "2026-12-16"],
  ])("%s", (q, from, to) => {
    const r = parseQueryRange(q, today);
    expect([r.from, r.to]).toEqual([from, to]);
  });
  it("never goes past today or over 366 days, and 'may' as a verb isn't a month", () => {
    expect(parseQueryRange("in December", today).to).toBe(today);
    const r = parseQueryRange("since January 2020", today);
    expect(r.to).toBe(today);
    expect(r.from).toBe("2025-12-16");
    expect(parseQueryRange("May I ask how I'm doing?", today).label).toBe("last 30 days");
  });
});

describe("context shaping", () => {
  const row = (day: string, v: Partial<MetricRow> = {}): MetricRow => ({ day, sleep_minutes: null, water_ml: null, steps: null, exercise_minutes: null, weight_kg: null, mood: null, stress: null, energy: null, calories: null, habit_checkins: null, habit_done_pct: null, ...v });
  it("stats use logged days only", () => {
    const s = metricStats([row("2026-12-01", { water_ml: 1000 }), row("2026-12-02"), row("2026-12-03", { water_ml: 2000 })]);
    expect(s.water_ml).toEqual({ logged_days: 2, average: 1500, min: 1000, max: 2000 });
    expect(s.steps).toEqual({ logged_days: 0, average: null, min: null, max: null });
  });
  it("short ranges send only days with data, without nulls", () => {
    const c = compactRows([row("2026-12-01", { water_ml: 500 }), row("2026-12-02")]);
    expect(c).toEqual({ granularity: "day", rows: [{ day: "2026-12-01", water_ml: 500 }] });
  });
  it("long ranges are weekly averages", () => {
    const rows = Array.from({ length: 120 }, (_, i) => {
      const d = new Date(Date.UTC(2026, 7, 3 + i)).toISOString().slice(0, 10); // 2026-08-03 is a Monday
      return row(d, i < 7 ? { steps: 1000 * (i + 1) } : {});
    });
    const c = compactRows(rows);
    expect(c.granularity).toBe("week");
    expect(c.rows).toEqual([{ week_of: "2026-08-03", steps_avg: 4000 }]);
  });
});

describe("validateAnswer", () => {
  it("accepts the schema and trims extras", () => {
    const a = validateAnswer({ answer: "Ok", highlights: ["a", 3, ""], suggestions: [], data_used: ["sleep"], uncertainty: "x", safety_flag: "weird" });
    expect(a).toEqual({ answer: "Ok", highlights: ["a"], suggestions: [], data_used: ["sleep"], uncertainty: "x", safety_flag: "none" });
  });
  it("rejects replies without an answer", () => {
    expect(validateAnswer({ highlights: [] })).toBeNull();
    expect(validateAnswer("text")).toBeNull();
  });
  it("flags urgent phrases", () => {
    expect(URGENT.test("I have chest pain and feel faint")).toBe(true);
    expect(URGENT.test("How did I sleep?")).toBe(false);
  });
});
