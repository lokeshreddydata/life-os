import { dateRange, type ISODate } from "./dates";

/**
 * Trend helpers for the health screens. Every series keeps days without an
 * entry as `null`, never 0: a day nobody logged is unknown, not empty.
 */

export interface SeriesPoint {
  date: ISODate;
  value: number | null;
}

export type Aggregate = "sum" | "avg" | "last" | "max";

/**
 * Builds one point per day from `from` to `to` (inclusive). Entries must be
 * given in chronological order when `last` is used.
 */
export function dailySeries(
  from: ISODate,
  to: ISODate,
  entries: { date: ISODate; value: number }[],
  aggregate: Aggregate,
): SeriesPoint[] {
  const byDate = new Map<ISODate, number[]>();
  for (const e of entries) {
    if (!Number.isFinite(e.value)) continue;
    const list = byDate.get(e.date);
    if (list) list.push(e.value);
    else byDate.set(e.date, [e.value]);
  }
  return dateRange(from, to).map((date) => {
    const values = byDate.get(date);
    if (!values?.length) return { date, value: null };
    if (aggregate === "sum") return { date, value: values.reduce((a, b) => a + b, 0) };
    if (aggregate === "avg") return { date, value: values.reduce((a, b) => a + b, 0) / values.length };
    if (aggregate === "max") return { date, value: Math.max(...values) };
    return { date, value: values[values.length - 1]! };
  });
}

export interface SeriesStats {
  /** Days with a value. */
  loggedDays: number;
  totalDays: number;
  average: number | null;
  min: number | null;
  max: number | null;
}

export function seriesStats(points: SeriesPoint[]): SeriesStats {
  const values = points.map((p) => p.value).filter((v): v is number => v !== null);
  return {
    loggedDays: values.length,
    totalDays: points.length,
    average: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null,
    min: values.length ? Math.min(...values) : null,
    max: values.length ? Math.max(...values) : null,
  };
}

/**
 * Trailing moving average over `window` days, using only days that have data.
 * A point is null when its window holds no values at all.
 */
export function movingAverage(points: SeriesPoint[], window: number): SeriesPoint[] {
  return points.map((p, i) => {
    const slice = points.slice(Math.max(0, i - window + 1), i + 1).map((x) => x.value).filter((v): v is number => v !== null);
    return { date: p.date, value: slice.length ? slice.reduce((a, b) => a + b, 0) / slice.length : null };
  });
}

/** How many logged days reached the target. Unlogged days are not counted as misses. */
export function daysMeetingTarget(points: SeriesPoint[], target: number | null): { met: number; logged: number } | null {
  if (!target || target <= 0) return null;
  const logged = points.filter((p) => p.value !== null);
  return { met: logged.filter((p) => (p.value as number) >= target).length, logged: logged.length };
}

export interface WeightChange {
  firstKg: number;
  firstDate: ISODate;
  latestKg: number;
  latestDate: ISODate;
  changeKg: number;
  /** Average change per week between the first and latest measurement; null under 7 days apart. */
  perWeekKg: number | null;
}

/** Change between the first and the latest weight in a range. Needs two measurements on different days. */
export function weightChange(points: SeriesPoint[]): WeightChange | null {
  const logged = points.filter((p): p is { date: ISODate; value: number } => p.value !== null);
  if (logged.length < 2) return null;
  const first = logged[0]!;
  const latest = logged[logged.length - 1]!;
  if (first.date === latest.date) return null;
  const days = (Date.parse(`${latest.date}T00:00:00Z`) - Date.parse(`${first.date}T00:00:00Z`)) / 86_400_000;
  const changeKg = latest.value - first.value;
  return {
    firstKg: first.value,
    firstDate: first.date,
    latestKg: latest.value,
    latestDate: latest.date,
    changeKg,
    perWeekKg: days >= 7 ? (changeKg / days) * 7 : null,
  };
}

/**
 * Minutes after 18:00 local time for a clock time in the user's time zone.
 * Bedtimes after midnight stay continuous (00:30 -> 390), which is what the
 * consistency score and the average bedtime need.
 */
export function minutesAfter6pm(instant: Date | string, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(
    new Date(instant),
  );
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return (((h - 18) * 60 + m) % 1440 + 1440) % 1440;
}

/** Clock time for a minutes-after-18:00 value, e.g. 330 -> "23:30". */
export function clockFromMinutesAfter6pm(minutes: number): string {
  const total = (Math.round(minutes) + 18 * 60) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** Simple wellbeing description for a 1-5 mood average, worded without judgement. */
export function moodLabel(value: number): string {
  if (value < 1.5) return "Very low";
  if (value < 2.5) return "Low";
  if (value < 3.5) return "Okay";
  if (value < 4.5) return "Good";
  return "Great";
}

/** Ranges the health screens offer. */
export const TREND_RANGES = [7, 30, 90] as const;
export type TrendRange = (typeof TREND_RANGES)[number];

export function parseTrendRange(value: unknown): TrendRange {
  const n = Number(value);
  return (TREND_RANGES as readonly number[]).includes(n) ? (n as TrendRange) : 30;
}

/** Entries may be backdated up to a year, never future-dated. */
export const MAX_BACKFILL_DAYS = 365;

export function isAllowedLogDate(date: ISODate, today: ISODate): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) return false;
  const diff = (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86_400_000;
  return diff >= 0 && diff <= MAX_BACKFILL_DAYS;
}
