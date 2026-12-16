import { addDays, daysBetween, isISODate, startOfIsoWeek, type ISODate } from "./dates";
import { formatDuration, formatVolume, formatWeight, kgToLb, mlToFlOz } from "./health";
import { seriesStats, type SeriesPoint, type SeriesStats } from "./trends";

/**
 * Analytics and report helpers. Like the health screens, days without data
 * stay null: averages and comparisons use logged days only, and a period
 * with no data is "no data", never 0.
 */

export const ANALYTICS_RANGES = ["7d", "30d", "90d", "6m", "1y"] as const;
export type AnalyticsRangeKey = (typeof ANALYTICS_RANGES)[number] | "custom";

const RANGE_DAYS: Record<(typeof ANALYTICS_RANGES)[number], number> = { "7d": 7, "30d": 30, "90d": 90, "6m": 182, "1y": 365 };
export const RANGE_LABELS: Record<AnalyticsRangeKey, string> = {
  "7d": "7 days",
  "30d": "30 days",
  "90d": "90 days",
  "6m": "6 months",
  "1y": "1 year",
  custom: "Custom",
};

/** Longest custom range, so one request never pulls years of rows. */
export const MAX_CUSTOM_DAYS = 731;

export interface AnalyticsRange {
  key: AnalyticsRangeKey;
  from: ISODate;
  to: ISODate;
  days: number;
  /** Charts over long ranges use weekly or monthly points. */
  bucket: Bucket;
}

export type Bucket = "day" | "week" | "month";

export function bucketFor(days: number): Bucket {
  if (days <= 92) return "day";
  if (days <= 400) return "week";
  return "month";
}

/**
 * Resolves a range from query parameters. Unknown keys fall back to 30 days.
 * A custom range must be valid dates, not in the future, from <= to, and at
 * most MAX_CUSTOM_DAYS long; otherwise an error message is returned.
 */
export function resolveAnalyticsRange(
  params: { range?: string | null; from?: string | null; to?: string | null },
  today: ISODate,
): { range: AnalyticsRange; error: string | null } {
  const fallback = (error: string | null) => ({ range: presetRange("30d", today), error });
  if (params.range === "custom") {
    const { from, to } = params;
    if (!from || !to || !isISODate(from) || !isISODate(to)) return fallback("Pick a start and end date.");
    if (from > to) return fallback("The start date must be before the end date.");
    if (to > today) return fallback("The end date can't be in the future.");
    const days = daysBetween(from, to) + 1;
    if (days > MAX_CUSTOM_DAYS) return fallback("Pick a range of two years or less.");
    return { range: { key: "custom", from, to, days, bucket: bucketFor(days) }, error: null };
  }
  const key = (ANALYTICS_RANGES as readonly string[]).includes(params.range ?? "") ? (params.range as (typeof ANALYTICS_RANGES)[number]) : "30d";
  return { range: presetRange(key, today), error: null };
}

export function presetRange(key: (typeof ANALYTICS_RANGES)[number], today: ISODate): AnalyticsRange {
  const days = RANGE_DAYS[key];
  return { key, from: addDays(today, -(days - 1)), to: today, days, bucket: bucketFor(days) };
}

/** The same number of days immediately before a range. */
export function previousRange(range: { from: ISODate; days: number }): { from: ISODate; to: ISODate } {
  return { from: addDays(range.from, -range.days), to: addDays(range.from, -1) };
}

/** The ISO week (Monday to Sunday) or calendar month that contains `date`. */
export function periodContaining(period: "week" | "month", date: ISODate): { from: ISODate; to: ISODate } {
  if (period === "week") {
    const from = startOfIsoWeek(date);
    return { from, to: addDays(from, 6) };
  }
  const from = `${date.slice(0, 7)}-01`;
  const next = new Date(`${from}T00:00:00Z`);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return { from, to: addDays(next.toISOString().slice(0, 10), -1) };
}

/** The period before the one containing `date`. */
export function previousPeriod(period: "week" | "month", date: ISODate): { from: ISODate; to: ISODate } {
  const current = periodContaining(period, date);
  return periodContaining(period, addDays(current.from, -1));
}

/**
 * Groups daily points into weeks (starting Monday) or months. Each bucket is
 * the average (or sum) of its logged days, and null when none were logged.
 * The bucket's date is its first day.
 */
export function bucketSeries(points: SeriesPoint[], bucket: Bucket, aggregate: "avg" | "sum" = "avg"): SeriesPoint[] {
  if (bucket === "day") return points;
  const groups = new Map<ISODate, number[]>();
  const order: ISODate[] = [];
  for (const p of points) {
    const key = bucket === "week" ? startOfIsoWeek(p.date) : `${p.date.slice(0, 7)}-01`;
    if (!groups.has(key)) {
      groups.set(key, []);
      order.push(key);
    }
    if (p.value !== null) groups.get(key)!.push(p.value);
  }
  return order.map((date) => {
    const v = groups.get(date)!;
    if (!v.length) return { date, value: null };
    const sum = v.reduce((a, b) => a + b, 0);
    return { date, value: aggregate === "sum" ? sum : sum / v.length };
  });
}

export interface Comparison {
  current: number | null;
  previous: number | null;
  /** current - previous; null unless both periods have data. */
  change: number | null;
  /** Percentage change; null when either side is missing or previous is 0. */
  changePct: number | null;
}

export function compareAverages(current: SeriesStats, previous: SeriesStats): Comparison {
  const c = current.average;
  const p = previous.average;
  const change = c !== null && p !== null ? c - p : null;
  return {
    current: c,
    previous: p,
    change,
    changePct: change !== null && p ? (change / Math.abs(p)) * 100 : null,
  };
}

/** Whether a higher value is better, worse, or neither for a metric. */
export type Direction = "up" | "down" | "neutral";

export interface MetricSummary {
  key: string;
  label: string;
  direction: Direction;
  points: SeriesPoint[];
  stats: SeriesStats;
  previousStats: SeriesStats;
  comparison: Comparison;
}

export function summarizeMetric(
  key: string,
  label: string,
  direction: Direction,
  current: SeriesPoint[],
  previous: SeriesPoint[],
): MetricSummary {
  const stats = seriesStats(current);
  const previousStats = seriesStats(previous);
  return { key, label, direction, points: current, stats, previousStats, comparison: compareAverages(stats, previousStats) };
}

/** "better", "worse" or "same" for a change, given which way is good. Small changes (under 3%) count as the same. */
export function changeTone(c: Comparison, direction: Direction): "better" | "worse" | "same" | null {
  if (c.change === null) return null;
  if (direction === "neutral") return "same";
  const pct = c.changePct ?? 0;
  if (Math.abs(pct) < 3) return "same";
  const up = c.change > 0;
  return (direction === "up") === up ? "better" : "worse";
}

/**
 * Plain-language highlights for a report. Rule-based, encouraging and never
 * shaming; only metrics with data in both periods are compared.
 */
export function reportHighlights(metrics: MetricSummary[], period: "week" | "month"): string[] {
  const span = period === "week" ? "last week" : "last month";
  const out: string[] = [];
  for (const m of metrics) {
    if (!m.stats.loggedDays) continue;
    const tone = changeTone(m.comparison, m.direction);
    if (tone === "better") out.push(`${m.label} improved compared with ${span}.`);
    else if (tone === "worse") out.push(`${m.label} was lower than ${span}. A small step this ${period} is enough to turn it around.`);
  }
  const best = metrics
    .filter((m) => m.stats.loggedDays >= 3)
    .sort((a, b) => b.stats.loggedDays / b.stats.totalDays - a.stats.loggedDays / a.stats.totalDays)[0];
  if (best) out.push(`You tracked ${best.label.toLowerCase()} on ${best.stats.loggedDays} of ${best.stats.totalDays} days.`);
  if (!out.length) out.push(`Not much was logged this ${period}. Logging a little each day makes the next report more useful.`);
  return out.slice(0, 5);
}

/**
 * CSV text from rows (RFC 4180 quoting). Nulls become empty cells, never 0.
 * Text cells starting with = + - @ are prefixed with ' so spreadsheet apps
 * don't run them as formulas.
 */
export function toCsv(header: string[], rows: (string | number | null | undefined)[][]): string {
  const cell = (v: string | number | null | undefined): string => {
    if (v === null || v === undefined) return "";
    if (typeof v === "number") return Number.isFinite(v) ? String(Math.round(v * 100) / 100) : "";
    let s = v;
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

export type MetricUnit = "score" | "pct" | "minutes" | "ml" | "steps" | "kg" | "rating" | "kcal";

/** A metric value for display, in the user's units. */
export function formatMetricValue(unit: MetricUnit | string, v: number, units: "metric" | "imperial" = "metric"): string {
  switch (unit) {
    case "pct":
      return `${Math.round(v)}%`;
    case "minutes":
      return formatDuration(Math.round(v));
    case "ml":
      return formatVolume(v, units);
    case "kg":
      return formatWeight(v, units);
    case "rating":
      return `${v.toFixed(1)}/5`;
    case "kcal":
      return `${Math.round(v).toLocaleString("en-US")} kcal`;
    default:
      return Math.round(v).toLocaleString("en-US");
  }
}

/** A signed change ("+12m", "−0.4 kg", "+5 pts"); null stays null. */
export function formatMetricChange(unit: MetricUnit | string, change: number | null, units: "metric" | "imperial" = "metric"): string | null {
  if (change === null) return null;
  const sign = change > 0 ? "+" : change < 0 ? "\u2212" : "±";
  const a = Math.abs(change);
  switch (unit) {
    case "score":
    case "pct":
      return `${sign}${Math.round(a)} pts`;
    case "minutes":
      return `${sign}${formatDuration(Math.round(a))}`;
    case "ml":
      return units === "imperial" ? `${sign}${Math.round(mlToFlOz(a))} fl oz` : `${sign}${Math.round(a)} ml`;
    case "kg":
      return units === "imperial" ? `${sign}${kgToLb(a).toFixed(1)} lb` : `${sign}${a.toFixed(1)} kg`;
    case "rating":
      return `${sign}${a.toFixed(1)}`;
    case "kcal":
      return `${sign}${Math.round(a).toLocaleString("en-US")} kcal`;
    default:
      return `${sign}${Math.round(a).toLocaleString("en-US")}`;
  }
}
