// Pure helpers for the AI functions (no Deno APIs, so they are unit tested
// with vitest from packages/business-logic/test/ai-logic.test.ts).

export type ISODate = string;

export function addDays(date: ISODate, days: number): ISODate {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function localDate(tz: string, at = new Date()): ISODate {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
  } catch {
    return at.toISOString().slice(0, 10);
  }
}

const daysBetween = (a: ISODate, b: ISODate) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
const mondayOf = (d: ISODate) => {
  const wd = new Date(`${d}T00:00:00Z`).getUTCDay();
  return addDays(d, -((wd + 6) % 7));
};
const monthStart = (d: ISODate) => `${d.slice(0, 7)}-01`;
const monthEnd = (d: ISODate) => {
  const n = new Date(`${monthStart(d)}T00:00:00Z`);
  n.setUTCMonth(n.getUTCMonth() + 1);
  return addDays(n.toISOString().slice(0, 10), -1);
};

export const MAX_CONTEXT_DAYS = 366;

export interface QueryRange {
  from: ISODate;
  to: ISODate;
  label: string;
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const UNIT_DAYS: Record<string, number> = { day: 1, week: 7, month: 30, year: 365 };
const WORD_NUM: Record<string, number> = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };

/**
 * The date range a question is about, from plain phrases such as "last week",
 * "past 3 months", "in November" or "since Oct 1". Defaults to the last 30
 * days. Never reaches past today and never longer than MAX_CONTEXT_DAYS.
 */
export function parseQueryRange(question: string, today: ISODate): QueryRange {
  const q = question.toLowerCase();
  const clamp = (r: QueryRange): QueryRange => {
    let { from, to } = r;
    if (to > today) to = today;
    if (from > to) from = to;
    if (daysBetween(from, to) + 1 > MAX_CONTEXT_DAYS) from = addDays(to, -(MAX_CONTEXT_DAYS - 1));
    return { ...r, from, to };
  };
  if (/\btoday\b/.test(q)) return { from: today, to: today, label: "today" };
  if (/\byesterday\b/.test(q)) return { from: addDays(today, -1), to: addDays(today, -1), label: "yesterday" };
  if (/\bthis week\b/.test(q)) return clamp({ from: mondayOf(today), to: today, label: "this week" });
  if (/\blast week\b/.test(q)) {
    const from = addDays(mondayOf(today), -7);
    return { from, to: addDays(from, 6), label: "last week" };
  }
  if (/\bthis month\b/.test(q)) return clamp({ from: monthStart(today), to: today, label: "this month" });
  if (/\blast month\b/.test(q)) {
    const end = addDays(monthStart(today), -1);
    return { from: monthStart(end), to: end, label: "last month" };
  }
  if (/\bthis year\b/.test(q)) return clamp({ from: `${today.slice(0, 4)}-01-01`, to: today, label: "this year" });
  const lastN = q.match(/\b(?:last|past|previous)\s+(\d{1,3}|a|one|two|three|four|five|six|seven|eight|nine|ten|twelve)?\s*(day|week|month|year)s?\b/);
  if (lastN) {
    const n = lastN[1] ? (WORD_NUM[lastN[1]] ?? Number(lastN[1])) : 1;
    const days = Math.max(1, n * UNIT_DAYS[lastN[2]!]!);
    return clamp({ from: addDays(today, -(days - 1)), to: today, label: `last ${lastN[1] ? `${n} ` : ""}${lastN[2]}${n > 1 ? "s" : ""}` });
  }
  const monthRe = new RegExp(`\\b(since|from|in|during|for)\\s+(${MONTHS.map((m) => `${m}|${m.slice(0, 3)}`).join("|")})\\.?\\s*(\\d{1,2})?(?:st|nd|rd|th)?,?\\s*(\\d{4})?\\b`);
  const m = q.match(monthRe);
  if (m && m[2]) {
    const idx = MONTHS.findIndex((x) => x.startsWith(m[2]!.slice(0, 3)));
    let year = m[4] ? Number(m[4]) : Number(today.slice(0, 4));
    const mm = String(idx + 1).padStart(2, "0");
    if (!m[4] && `${year}-${mm}-01` > today) year -= 1; // "in November" in early December means the last one
    const start = `${year}-${mm}-01`;
    if (m[1] === "since" || m[1] === "from") {
      const day = m[3] ? String(Number(m[3])).padStart(2, "0") : "01";
      return clamp({ from: `${year}-${mm}-${day}`, to: today, label: `since ${start.slice(0, 7)}${m[3] ? `-${day}` : ""}` });
    }
    return clamp({ from: start, to: monthEnd(start), label: `${MONTHS[idx]![0]!.toUpperCase()}${MONTHS[idx]!.slice(1)} ${year}` });
  }
  return { from: addDays(today, -29), to: today, label: "last 30 days" };
}

export type MetricRow = Record<string, number | string | null> & { day: string };

export const METRIC_KEYS = [
  "sleep_minutes",
  "water_ml",
  "steps",
  "exercise_minutes",
  "weight_kg",
  "mood",
  "stress",
  "energy",
  "calories",
  "habit_done_pct",
] as const;

export interface MetricStat {
  logged_days: number;
  average: number | null;
  min: number | null;
  max: number | null;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Averages over logged days only; null means nothing logged. */
export function metricStats(rows: MetricRow[]): Record<string, MetricStat> {
  const out: Record<string, MetricStat> = {};
  for (const k of METRIC_KEYS) {
    const v = rows.map((r) => r[k]).filter((x): x is number => typeof x === "number" && Number.isFinite(x));
    out[k] = {
      logged_days: v.length,
      average: v.length ? round1(v.reduce((a, b) => a + b, 0) / v.length) : null,
      min: v.length ? Math.min(...v) : null,
      max: v.length ? Math.max(...v) : null,
    };
  }
  return out;
}

/**
 * Rows to send to the model: daily for up to 92 days, otherwise one row per
 * week (Monday start) with averages of logged days. Rows with nothing logged
 * are dropped, so the model sees fewer, real data points.
 */
export function compactRows(rows: MetricRow[]): { granularity: "day" | "week"; rows: Record<string, unknown>[] } {
  const hasData = (r: Record<string, unknown>) => METRIC_KEYS.some((k) => typeof r[k] === "number");
  if (rows.length <= 92) {
    return {
      granularity: "day",
      rows: rows.filter(hasData).map((r) => Object.fromEntries(Object.entries(r).filter(([k, v]) => k === "day" || (v !== null && k !== "habit_checkins")))),
    };
  }
  const weeks = new Map<string, MetricRow[]>();
  for (const r of rows) {
    const w = mondayOf(r.day);
    weeks.set(w, [...(weeks.get(w) ?? []), r]);
  }
  const out: Record<string, unknown>[] = [];
  for (const [week, list] of weeks) {
    const s = metricStats(list);
    const row: Record<string, unknown> = { week_of: week };
    for (const k of METRIC_KEYS) if (s[k]!.average !== null) row[`${k}_avg`] = s[k]!.average;
    if (Object.keys(row).length > 1) out.push(row);
  }
  return { granularity: "week", rows: out };
}

export interface AiAnswer {
  answer: string;
  highlights: string[];
  suggestions: string[];
  data_used: string[];
  uncertainty: string;
  safety_flag: "none" | "see_professional" | "urgent";
}

/** Checks and trims a model reply; null when it isn't the expected shape. */
export function validateAnswer(raw: unknown): AiAnswer | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.answer !== "string" || !r.answer.trim()) return null;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x.trim()).slice(0, 8).map((x) => x.slice(0, 500)) : []);
  const flag = r.safety_flag === "urgent" || r.safety_flag === "see_professional" ? r.safety_flag : "none";
  return {
    answer: r.answer.slice(0, 6000),
    highlights: list(r.highlights),
    suggestions: list(r.suggestions),
    data_used: list(r.data_used),
    uncertainty: typeof r.uncertainty === "string" ? r.uncertainty.slice(0, 1000) : "",
    safety_flag: flag,
  };
}

export const URGENT =
  /\b(chest pain|can'?t breathe|cannot breathe|short(ness)? of breath|stroke|faint(ed|ing)?|seizure|overdose|suicid|kill myself|end my life|self[- ]harm|severe bleeding|anaphyla)/i;
