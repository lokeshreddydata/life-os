import { addDays, zonedTimeToUtc, type ISODate } from "./dates";

const MAX_SLEEP_MINUTES = 20 * 60;

/** Minutes between two instants; null when the range is invalid. */
export function sleepDurationMinutes(bedtime: Date | string, wakeTime: Date | string): number | null {
  const start = new Date(bedtime).getTime();
  const end = new Date(wakeTime).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return null;
  const minutes = Math.round((end - start) / 60_000);
  return minutes > MAX_SLEEP_MINUTES ? null : minutes;
}

/**
 * Builds bedtime and wake-up instants from wall-clock times entered for the
 * morning the user woke up (`wakeDate`). If the bedtime is later on the clock
 * than the wake time (e.g. 23:30 -> 07:00) the bedtime is placed on the
 * previous day, so entries that cross midnight work automatically.
 */
export function buildSleepWindow(
  wakeDate: ISODate,
  bedtime: string,
  wakeTime: string,
  tz: string,
): { bedtime: Date; wakeTime: Date; durationMinutes: number } | null {
  const wake = zonedTimeToUtc(wakeDate, wakeTime, tz);
  let bed = zonedTimeToUtc(wakeDate, bedtime, tz);
  if (bed.getTime() >= wake.getTime()) bed = zonedTimeToUtc(addDays(wakeDate, -1), bedtime, tz);
  const durationMinutes = sleepDurationMinutes(bed, wake);
  if (durationMinutes === null) return null;
  return { bedtime: bed, wakeTime: wake, durationMinutes };
}

/**
 * Sleep consistency (0-100): how stable bedtimes are, from the standard
 * deviation of bedtime (minutes after 18:00 local). 0 min SD -> 100,
 * 90+ min SD -> 0. Needs at least 3 nights.
 */
export function sleepConsistency(bedtimeMinutesAfter6pm: number[]): number | null {
  if (bedtimeMinutesAfter6pm.length < 3) return null;
  const mean = bedtimeMinutesAfter6pm.reduce((a, b) => a + b, 0) / bedtimeMinutesAfter6pm.length;
  const variance =
    bedtimeMinutesAfter6pm.reduce((a, b) => a + (b - mean) ** 2, 0) / bedtimeMinutesAfter6pm.length;
  const sd = Math.sqrt(variance);
  return Math.max(0, Math.round(100 - (sd / 90) * 100));
}
