import { describe, expect, it } from "vitest";
import {
  bucketSeries,
  changeTone,
  compareAverages,
  periodContaining,
  previousPeriod,
  previousRange,
  reportHighlights,
  resolveAnalyticsRange,
  seriesStats,
  summarizeMetric,
  toCsv,
  type SeriesPoint,
} from "../src";

const pts = (from: string, values: (number | null)[]): SeriesPoint[] =>
  values.map((value, i) => {
    const d = new Date(`${from}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return { date: d.toISOString().slice(0, 10), value };
  });

describe("resolveAnalyticsRange", () => {
  const today = "2026-12-16";
  it("presets end today", () => {
    const { range } = resolveAnalyticsRange({ range: "7d" }, today);
    expect(range).toMatchObject({ from: "2026-12-10", to: today, days: 7, bucket: "day" });
    expect(resolveAnalyticsRange({ range: "1y" }, today).range.bucket).toBe("week");
  });
  it("falls back to 30 days for unknown keys", () => {
    expect(resolveAnalyticsRange({ range: "bogus" }, today).range.days).toBe(30);
  });
  it("validates custom ranges", () => {
    expect(resolveAnalyticsRange({ range: "custom", from: "2026-11-01", to: "2026-11-30" }, today).range).toMatchObject({ key: "custom", days: 30 });
    expect(resolveAnalyticsRange({ range: "custom", from: "2026-12-10", to: "2026-12-01" }, today).error).toMatch(/before/);
    expect(resolveAnalyticsRange({ range: "custom", from: "2026-12-10", to: "2026-12-20" }, today).error).toMatch(/future/);
    expect(resolveAnalyticsRange({ range: "custom", from: "2020-01-01", to: "2026-12-01" }, today).error).toMatch(/two years/);
    expect(resolveAnalyticsRange({ range: "custom", from: "x", to: "2026-12-01" }, today).error).toBeTruthy();
    expect(resolveAnalyticsRange({ range: "custom", from: "2024-12-01", to: "2026-12-01" }, today).range.bucket).toBe("month");
  });
  it("previous range has the same length", () => {
    expect(previousRange({ from: "2026-12-10", days: 7 })).toEqual({ from: "2026-12-03", to: "2026-12-09" });
  });
});

describe("periods", () => {
  it("weeks start on Monday", () => {
    expect(periodContaining("week", "2026-12-16")).toEqual({ from: "2026-12-14", to: "2026-12-20" });
    expect(previousPeriod("week", "2026-12-16")).toEqual({ from: "2026-12-07", to: "2026-12-13" });
  });
  it("months handle lengths and year boundaries", () => {
    expect(periodContaining("month", "2026-02-10")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(previousPeriod("month", "2026-01-15")).toEqual({ from: "2025-12-01", to: "2025-12-31" });
  });
});

describe("bucketSeries", () => {
  it("averages logged days per week and keeps empty weeks null", () => {
    // 2026-12-07 is a Monday.
    const p = pts("2026-12-07", [10, null, 20, null, null, null, null, null, null, null, null, null, null, null]);
    expect(bucketSeries(p, "week")).toEqual([
      { date: "2026-12-07", value: 15 },
      { date: "2026-12-14", value: null },
    ]);
    expect(bucketSeries(p, "week", "sum")[0]!.value).toBe(30);
  });
  it("groups by calendar month", () => {
    const p = pts("2026-11-29", [1, 3, 5, null]);
    expect(bucketSeries(p, "month")).toEqual([
      { date: "2026-11-01", value: 2 },
      { date: "2026-12-01", value: 5 },
    ]);
  });
});

describe("comparisons", () => {
  it("needs data in both periods", () => {
    const c = compareAverages(seriesStats(pts("2026-12-01", [8, 6])), seriesStats(pts("2026-11-24", [null, null])));
    expect(c).toEqual({ current: 7, previous: null, change: null, changePct: null });
  });
  it("tone follows the metric direction", () => {
    const c = compareAverages(seriesStats(pts("2026-12-01", [110])), seriesStats(pts("2026-11-24", [100])));
    expect(c.changePct).toBeCloseTo(10);
    expect(changeTone(c, "up")).toBe("better");
    expect(changeTone(c, "down")).toBe("worse");
    expect(changeTone(compareAverages(seriesStats(pts("2026-12-01", [101])), seriesStats(pts("2026-11-24", [100]))), "up")).toBe("same");
  });
  it("highlights are supportive and skip metrics without data", () => {
    const sleep = summarizeMetric("sleep", "Sleep", "up", pts("2026-12-07", [400, 420, 430, null, null, null, null]), pts("2026-11-30", [360, 360, null, null, null, null, null]));
    const water = summarizeMetric("water", "Water", "up", pts("2026-12-07", [null, null]), pts("2026-11-30", [2000, 2000]));
    const h = reportHighlights([sleep, water], "week");
    expect(h[0]).toBe("Sleep improved compared with last week.");
    expect(h.join(" ")).not.toMatch(/Water/);
    expect(h).toContain("You tracked sleep on 3 of 7 days.");
    expect(reportHighlights([water], "month")[0]).toMatch(/Not much was logged/);
  });
});

describe("toCsv", () => {
  it("quotes, keeps nulls empty and neutralises formulas", () => {
    const csv = toCsv(["date", "note", "value"], [
      ["2026-12-01", 'say "hi", ok', 1.234],
      ["2026-12-02", "=HYPERLINK(1)", null],
      ["2026-12-03", "-5", 0],
    ]);
    expect(csv).toBe('date,note,value\r\n2026-12-01,"say ""hi"", ok",1.23\r\n2026-12-02,\'=HYPERLINK(1),\r\n2026-12-03,\'-5,0\r\n');
  });
});

describe("formatting", async () => {
  const { formatMetricValue, formatMetricChange } = await import("../src");
  it("formats values and signed changes in the user's units", () => {
    expect(formatMetricValue("minutes", 450)).toBe("7h 30m");
    expect(formatMetricValue("ml", 2500)).toBe("2.5 L");
    expect(formatMetricValue("kg", 72.14, "imperial")).toBe("159.0 lb");
    expect(formatMetricValue("pct", 66.6)).toBe("67%");
    expect(formatMetricChange("kg", -0.44)).toBe("−0.4 kg");
    expect(formatMetricChange("score", 5)).toBe("+5 pts");
    expect(formatMetricChange("minutes", 25)).toBe("+25m");
    expect(formatMetricChange("steps", null)).toBeNull();
  });
});
