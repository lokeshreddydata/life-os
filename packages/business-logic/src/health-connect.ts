import { localDate, type ISODate } from "./dates";

/**
 * Maps Android Health Connect records to LIFEOS rows. Pure: the phone reads
 * the records and the database function `import_health_connect` stores the
 * rows, skipping any it already has (by Health Connect record id).
 * Values outside the database's plausibility ranges are dropped, not clamped.
 */

export const HEALTH_CONNECT_TYPES = ["Steps", "SleepSession", "Weight", "RestingHeartRate", "ExerciseSession"] as const;

interface Meta {
  metadata?: { id?: string };
}
export interface HcSteps extends Meta { startTime: string; endTime: string; count: number }
export interface HcSleep extends Meta { startTime: string; endTime: string }
export interface HcWeight extends Meta { time: string; weight: { inKilograms: number } }
export interface HcRestingHr extends Meta { time: string; beatsPerMinute: number }
export interface HcExercise extends Meta { startTime: string; endTime: string; exerciseType?: number; title?: string }

export interface HcImport {
  metrics: { metric_type: "steps" | "weight_kg" | "resting_heart_rate_bpm"; value: number; measured_at: string; log_date: ISODate; external_id: string }[];
  sleep: { bedtime: string; wake_time: string; sleep_date: ISODate; is_nap: boolean; external_id: string }[];
  workouts: { workout_type: string; duration_minutes: number; started_at: string; log_date: ISODate; external_id: string }[];
}

// A few common Health Connect exercise types; anything else is "Workout".
const EXERCISE_NAMES: Record<number, string> = {
  8: "Cycling",
  37: "Hiking",
  56: "Running",
  57: "Running",
  74: "Swimming",
  79: "Walking",
  81: "Weightlifting",
  83: "Yoga",
  70: "Strength training",
};

const minutesBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 60_000);

export function mapHealthConnect(
  input: { steps?: HcSteps[]; sleep?: HcSleep[]; weight?: HcWeight[]; restingHeartRate?: HcRestingHr[]; exercise?: HcExercise[] },
  tz: string,
): HcImport {
  const out: HcImport = { metrics: [], sleep: [], workouts: [] };

  // Steps arrive as many short intervals; store one total per day. The id
  // carries the total, so a later sync with more steps adds a new reading
  // (steps use the day's highest reading) and never rewrites an old one.
  const perDay = new Map<ISODate, { total: number; last: string }>();
  for (const s of input.steps ?? []) {
    if (!(s.count >= 0)) continue;
    const day = localDate(tz, new Date(s.startTime));
    const cur = perDay.get(day) ?? { total: 0, last: s.endTime };
    cur.total += Math.round(s.count);
    if (s.endTime > cur.last) cur.last = s.endTime;
    perDay.set(day, cur);
  }
  for (const [day, { total, last }] of perDay) {
    if (total > 200000) continue;
    out.metrics.push({ metric_type: "steps", value: total, measured_at: last, log_date: day, external_id: `steps:${day}:${total}` });
  }

  for (const w of input.weight ?? []) {
    const kg = Math.round(w.weight.inKilograms * 100) / 100;
    if (!w.metadata?.id || kg < 20 || kg > 400) continue;
    out.metrics.push({ metric_type: "weight_kg", value: kg, measured_at: w.time, log_date: localDate(tz, new Date(w.time)), external_id: w.metadata.id });
  }
  for (const h of input.restingHeartRate ?? []) {
    if (!h.metadata?.id || h.beatsPerMinute < 20 || h.beatsPerMinute > 250) continue;
    out.metrics.push({
      metric_type: "resting_heart_rate_bpm",
      value: Math.round(h.beatsPerMinute),
      measured_at: h.time,
      log_date: localDate(tz, new Date(h.time)),
      external_id: h.metadata.id,
    });
  }
  for (const s of input.sleep ?? []) {
    const mins = minutesBetween(s.startTime, s.endTime);
    if (!s.metadata?.id || mins <= 0 || mins > 20 * 60) continue;
    out.sleep.push({
      bedtime: s.startTime,
      wake_time: s.endTime,
      sleep_date: localDate(tz, new Date(s.endTime)),
      is_nap: mins < 180,
      external_id: s.metadata.id,
    });
  }
  for (const e of input.exercise ?? []) {
    const mins = minutesBetween(e.startTime, e.endTime);
    if (!e.metadata?.id || mins < 1 || mins > 1440) continue;
    const name = (e.title?.trim() || EXERCISE_NAMES[e.exerciseType ?? -1] || "Workout").slice(0, 60);
    out.workouts.push({ workout_type: name, duration_minutes: mins, started_at: e.startTime, log_date: localDate(tz, new Date(e.startTime)), external_id: e.metadata.id });
  }
  return out;
}
