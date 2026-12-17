import { describe, expect, it } from "vitest";
import {
  clockFromMinutesAfter6pm,
  dailySeries,
  daysMeetingTarget,
  minutesAfter6pm,
  moodLabel,
  movingAverage,
  parseTrendRange,
  seriesStats,
  weightChange,
} from "../src";

describe("dailySeries", () => {
  const entries = [
    { date: "2026-12-01", value: 250 },
    { date: "2026-12-01", value: 500 },
    { date: "2026-12-03", value: 1000 },
  ];

  it("keeps unlogged days as null, never zero", () => {
    const s = dailySeries("2026-12-01", "2026-12-04", entries, "sum");
    expect(s.map((p) => p.value)).toEqual([750, null, 1000, null]);
  });

  it("supports avg and last", () => {
    expect(dailySeries("2026-12-01", "2026-12-01", entries, "avg")[0]!.value).toBe(375);
    expect(dailySeries("2026-12-01", "2026-12-01", entries, "last")[0]!.value).toBe(500);
  });

  it("ignores entries outside the range", () => {
    expect(dailySeries("2026-12-02", "2026-12-02", entries, "sum")[0]!.value).toBeNull();
  });
});

describe("seriesStats and targets", () => {
  const s = dailySeries("2026-12-01", "2026-12-05", [
    { date: "2026-12-01", value: 2000 },
    { date: "2026-12-02", value: 1500 },
    { date: "2026-12-04", value: 2500 },
  ], "sum");

  it("averages only logged days", () => {
    expect(seriesStats(s)).toEqual({ loggedDays: 3, totalDays: 5, average: 2000, min: 1500, max: 2500 });
  });

  it("returns empty stats when nothing is logged", () => {
    expect(seriesStats(dailySeries("2026-12-01", "2026-12-02", [], "sum")).average).toBeNull();
  });

  it("counts target days among logged days only", () => {
    expect(daysMeetingTarget(s, 2000)).toEqual({ met: 2, logged: 3 });
    expect(daysMeetingTarget(s, null)).toBeNull();
  });
});

describe("movingAverage", () => {
  it("averages the available values in the trailing window", () => {
    const s = dailySeries("2026-12-01", "2026-12-04", [
      { date: "2026-12-01", value: 80 },
      { date: "2026-12-03", value: 79 },
    ], "last");
    expect(movingAverage(s, 2).map((p) => p.value)).toEqual([80, 80, 79, 79]);
    expect(movingAverage(dailySeries("2026-12-01", "2026-12-02", [], "last"), 7).every((p) => p.value === null)).toBe(true);
  });
});

describe("weightChange", () => {
  it("needs two measurements on different days", () => {
    expect(weightChange(dailySeries("2026-12-01", "2026-12-03", [{ date: "2026-12-02", value: 80 }], "last"))).toBeNull();
  });

  it("reports change and weekly rate", () => {
    const s = dailySeries("2026-12-01", "2026-12-15", [
      { date: "2026-12-01", value: 82 },
      { date: "2026-12-15", value: 81 },
    ], "last");
    const c = weightChange(s)!;
    expect(c.changeKg).toBeCloseTo(-1);
    expect(c.perWeekKg).toBeCloseTo(-0.5);
  });

  it("leaves the weekly rate out under a week", () => {
    const s = dailySeries("2026-12-01", "2026-12-03", [
      { date: "2026-12-01", value: 82 },
      { date: "2026-12-03", value: 81.5 },
    ], "last");
    expect(weightChange(s)!.perWeekKg).toBeNull();
  });
});

describe("bedtime clock helpers", () => {
  it("measures bedtimes continuously across midnight in the user's zone", () => {
    expect(minutesAfter6pm("2026-12-14T23:30:00Z", "UTC")).toBe(330);
    expect(minutesAfter6pm("2026-12-15T00:30:00Z", "UTC")).toBe(390);
    // 18:00 UTC is 23:30 in Kolkata
    expect(minutesAfter6pm("2026-12-14T18:00:00Z", "Asia/Kolkata")).toBe(330);
  });

  it("formats back to a clock time", () => {
    expect(clockFromMinutesAfter6pm(330)).toBe("23:30");
    expect(clockFromMinutesAfter6pm(390)).toBe("00:30");
  });
});

describe("misc", () => {
  it("labels mood averages", () => {
    expect(moodLabel(1.2)).toBe("Very low");
    expect(moodLabel(3.4)).toBe("Okay");
    expect(moodLabel(4.6)).toBe("Great");
  });

  it("parses ranges with a safe default", () => {
    expect(parseTrendRange("7")).toBe(7);
    expect(parseTrendRange("365")).toBe(30);
    expect(parseTrendRange(undefined)).toBe(30);
  });
});

describe("isAllowedLogDate", () => {
  it("allows today and the past year, never the future", async () => {
    const { isAllowedLogDate } = await import("../src");
    expect(isAllowedLogDate("2026-12-15", "2026-12-15")).toBe(true);
    expect(isAllowedLogDate("2026-01-01", "2026-12-15")).toBe(true);
    expect(isAllowedLogDate("2026-12-16", "2026-12-15")).toBe(false);
    expect(isAllowedLogDate("2025-12-01", "2026-12-15")).toBe(false);
    expect(isAllowedLogDate("2026-02-30x", "2026-12-15")).toBe(false);
  });
});

describe("vitals", async () => {
  const { bloodPressureAlert, restingHeartRateAlert, formatBodyMeasurement, dailySeries: ds } = await import("../src");
  it("flags only readings that warrant attention", () => {
    expect(bloodPressureAlert(120, 80)).toBeNull();
    expect(bloodPressureAlert(185, 100)?.level).toBe("urgent");
    expect(bloodPressureAlert(150, 122)?.level).toBe("urgent");
    expect(bloodPressureAlert(85, 55)?.level).toBe("check");
    expect(restingHeartRateAlert(62)).toBeNull();
    expect(restingHeartRateAlert(130)?.level).toBe("check");
  });
  it("formats body measurements per unit system", () => {
    expect(formatBodyMeasurement("waist_cm", 81.3, "metric")).toBe("81.3 cm");
    expect(formatBodyMeasurement("waist_cm", 81.28, "imperial")).toBe("32.0 in");
    expect(formatBodyMeasurement("body_fat_pct", 18, "imperial")).toBe("18.0%");
  });
  it("takes the highest step count of the day", () => {
    expect(ds("2026-12-01", "2026-12-01", [{ date: "2026-12-01", value: 4000 }, { date: "2026-12-01", value: 9000 }, { date: "2026-12-01", value: 7000 }], "max")[0]!.value).toBe(9000);
  });
});
