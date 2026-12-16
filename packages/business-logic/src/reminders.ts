import { addDays, isoWeekday, localDate, zonedTimeToUtc, type ISODate } from "./dates";
import { isHabitScheduledOn, type HabitSchedule } from "./habits";

/**
 * Reminder planning. The phone schedules local notifications from this plan;
 * nothing here sends anything. Pure, so it is unit tested.
 */

export const REMINDER_TYPES = ["morning_routine", "water", "exercise", "meal", "evening_habits", "sleep", "daily_review", "custom"] as const;
export type ReminderType = (typeof REMINDER_TYPES)[number] | "habit";

export const REMINDER_TYPE_LABELS: Record<ReminderType, string> = {
  morning_routine: "Morning routine",
  water: "Water",
  exercise: "Exercise",
  meal: "Meal",
  evening_habits: "Evening habits",
  sleep: "Wind down for sleep",
  daily_review: "Daily review",
  custom: "Custom",
  habit: "Habit",
};

const BODIES: Record<ReminderType, string> = {
  morning_routine: "A good moment to start your morning routine.",
  water: "Time for a glass of water.",
  exercise: "A little movement counts. Ready when you are.",
  meal: "Time to eat. Log it if you like.",
  evening_habits: "A few habits are still open for today.",
  sleep: "Time to start winding down.",
  daily_review: "How did today go? Take a minute to check in.",
  custom: "Your reminder.",
  habit: "Ready when you are.",
};

export interface ReminderLike {
  id: string;
  reminder_type: string;
  title: string;
  time_of_day: string; // HH:MM or HH:MM:SS
  days_of_week: number[]; // ISO 1 = Monday … 7 = Sunday
  repeat_every_minutes: number | null;
  end_time: string | null;
  is_enabled: boolean;
}

export interface HabitReminderLike extends HabitSchedule {
  id: string;
  name: string;
  reminder_enabled: boolean;
  reminder_time: string | null;
}

export interface QuietHours {
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
  max_per_day: number;
}

export interface PlannedNotification {
  key: string;
  source: "reminder" | "habit";
  sourceId: string;
  title: string;
  body: string;
  date: ISODate;
  time: string; // HH:MM, local
  at: Date;
}

const hhmm = (t: string) => t.slice(0, 5);
const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const fromMinutes = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** Is a local time inside quiet hours? Windows may cross midnight (22:00–07:00). Start is inclusive, end exclusive. */
export function inQuietHours(time: string, start: string | null, end: string | null): boolean {
  if (!start || !end) return false;
  const t = toMinutes(time);
  const s = toMinutes(start);
  const e = toMinutes(end);
  if (s === e) return false;
  return s < e ? t >= s && t < e : t >= s || t < e;
}

/** Local times a reminder fires on one day: once, or every N minutes until its end time. */
export function reminderTimes(r: Pick<ReminderLike, "time_of_day" | "repeat_every_minutes" | "end_time">): string[] {
  const start = toMinutes(r.time_of_day);
  if (!r.repeat_every_minutes || !r.end_time) return [fromMinutes(start)];
  const end = toMinutes(r.end_time);
  const out: string[] = [];
  for (let m = start; m <= end && out.length < 48; m += r.repeat_every_minutes) out.push(fromMinutes(m));
  return out;
}

/**
 * The notifications to schedule for the next `days` days, honouring the
 * reminder's weekdays, quiet hours and the daily maximum (earliest first).
 * Habit reminders follow the habit's own schedule and are skipped today if
 * the habit is already logged.
 */
export function planNotifications(input: {
  reminders: ReminderLike[];
  habits: HabitReminderLike[];
  prefs: QuietHours;
  tz: string;
  now: Date;
  days?: number;
  limit?: number;
  loggedToday?: Set<string>;
}): PlannedNotification[] {
  const { reminders, habits, prefs, tz, now } = input;
  const days = input.days ?? 7;
  const limit = input.limit ?? 60;
  const today = localDate(tz, now);
  const out: PlannedNotification[] = [];

  for (let i = 0; i < days; i++) {
    const date = addDays(today, i);
    const dow = isoWeekday(date);
    const day: PlannedNotification[] = [];
    const add = (source: "reminder" | "habit", sourceId: string, title: string, body: string, time: string) => {
      if (inQuietHours(time, prefs.quiet_hours_start, prefs.quiet_hours_end)) return;
      const at = zonedTimeToUtc(date, time, tz);
      if (at.getTime() <= now.getTime()) return;
      day.push({ key: `${source}:${sourceId}:${date}T${time}`, source, sourceId, title, body, date, time, at });
    };
    for (const r of reminders) {
      if (!r.is_enabled || !r.days_of_week.includes(dow)) continue;
      const type = (r.reminder_type in BODIES ? r.reminder_type : "custom") as ReminderType;
      for (const t of reminderTimes(r)) add("reminder", r.id, r.title, BODIES[type], t);
    }
    for (const h of habits) {
      if (!h.reminder_enabled || !h.reminder_time || !isHabitScheduledOn(h, date)) continue;
      if (i === 0 && input.loggedToday?.has(h.id)) continue;
      add("habit", h.id, h.name, BODIES.habit, hhmm(h.reminder_time));
    }
    day.sort((a, b) => a.at.getTime() - b.at.getTime());
    out.push(...day.slice(0, Math.max(0, prefs.max_per_day)));
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, limit);
}

/** Short text such as "Every day at 08:00" or "Mon, Wed every 60 min 09:00–17:00". */
export function describeReminder(r: Pick<ReminderLike, "time_of_day" | "days_of_week" | "repeat_every_minutes" | "end_time">): string {
  const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const sorted = [...r.days_of_week].sort();
  const days =
    sorted.length === 7 ? "Every day" : sorted.join() === "1,2,3,4,5" ? "Weekdays" : sorted.join() === "6,7" ? "Weekends" : sorted.map((d) => names[d - 1]).join(", ");
  const start = hhmm(r.time_of_day);
  if (r.repeat_every_minutes && r.end_time) return `${days}, every ${r.repeat_every_minutes} min ${start}–${hhmm(r.end_time)}`;
  return `${days} at ${start}`;
}
