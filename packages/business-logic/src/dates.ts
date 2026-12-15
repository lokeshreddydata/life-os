/**
 * Date helpers. LIFEOS stores "calendar" dates as ISO strings (YYYY-MM-DD)
 * in the user's own timezone, so all daily maths is timezone-safe and does
 * not depend on where the server or device happens to run.
 */

export type ISODate = string; // YYYY-MM-DD

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isISODate(value: string): value is ISODate {
  if (!DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** Calendar date for `at` in the IANA timezone `tz`. */
export function localDate(tz: string, at: Date = new Date()): ISODate {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Hour of day (0-23) for `at` in timezone `tz`. */
export function localHour(tz: string, at: Date = new Date()): number {
  const h = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hour12: false }).format(at);
  return Number(h) % 24;
}

export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function toUTC(date: ISODate): Date {
  return new Date(`${date}T00:00:00Z`);
}

export function addDays(date: ISODate, days: number): ISODate {
  const d = toUTC(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Whole days from `a` to `b` (positive when b is later). */
export function daysBetween(a: ISODate, b: ISODate): number {
  return Math.round((toUTC(b).getTime() - toUTC(a).getTime()) / 86_400_000);
}

/** ISO weekday: 1 = Monday ... 7 = Sunday. */
export function isoWeekday(date: ISODate): number {
  const js = toUTC(date).getUTCDay(); // 0 = Sunday
  return js === 0 ? 7 : js;
}

export function startOfIsoWeek(date: ISODate): ISODate {
  return addDays(date, 1 - isoWeekday(date));
}

/** Inclusive list of dates from `from` to `to`. */
export function dateRange(from: ISODate, to: ISODate): ISODate[] {
  const out: ISODate[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Offset (minutes) of timezone `tz` from UTC at instant `at`. */
function tzOffsetMinutes(tz: string, at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUTC = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((asUTC - at.getTime()) / 60_000);
}

/**
 * Converts a wall-clock time ("HH:MM") on `date` in timezone `tz` to a UTC
 * Date. Handles DST by re-checking the offset at the resulting instant.
 */
export function zonedTimeToUtc(date: ISODate, time: string, tz: string): Date {
  const [hh, mm] = time.split(":").map(Number);
  const naive = Date.UTC(
    Number(date.slice(0, 4)),
    Number(date.slice(5, 7)) - 1,
    Number(date.slice(8, 10)),
    hh ?? 0,
    mm ?? 0,
  );
  let result = naive - tzOffsetMinutes(tz, new Date(naive)) * 60_000;
  const corrected = naive - tzOffsetMinutes(tz, new Date(result)) * 60_000;
  if (corrected !== result) result = corrected;
  return new Date(result);
}

export function greetingFor(hour: number): string {
  if (hour < 5) return "Good night";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function formatLongDate(date: ISODate, locale = "en-US"): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(toUTC(date));
}

export function formatShortWeekday(date: ISODate, locale = "en-US"): string {
  return new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }).format(toUTC(date));
}
