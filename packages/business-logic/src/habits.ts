import type { HabitFrequency, HabitLogStatus } from "@lifeos/types";
import { addDays, daysBetween, isoWeekday, startOfIsoWeek, type ISODate } from "./dates";

/** The subset of a habit row that scheduling needs. */
export interface HabitSchedule {
  frequency: HabitFrequency | string;
  weekdays: number[];
  times_per_week: number | null;
  interval_days: number | null;
  start_date: ISODate;
  is_archived?: boolean;
}

export interface HabitLogLite {
  log_date: ISODate;
  status: HabitLogStatus | string;
}

/** Credit a status earns toward completion. Skipped / N/A earn nothing and cost nothing. */
export function statusCredit(status: string): number | null {
  switch (status) {
    case "completed":
      return 1;
    case "partial":
      return 0.5;
    case "skipped":
    case "not_applicable":
      return null; // excluded from the denominator: never an automatic failure
    default:
      return 0;
  }
}

/**
 * Is the habit scheduled on `date`? Weekly habits are "available" every day
 * of the week; use `isHabitDueOn` to know whether one still needs doing.
 */
export function isHabitScheduledOn(habit: HabitSchedule, date: ISODate): boolean {
  if (habit.is_archived) return false;
  if (date < habit.start_date) return false;
  switch (habit.frequency) {
    case "daily":
    case "weekly":
      return true;
    case "weekdays":
      return habit.weekdays.includes(isoWeekday(date));
    case "custom": {
      const n = habit.interval_days ?? 1;
      return daysBetween(habit.start_date, date) % n === 0;
    }
    default:
      return false;
  }
}

/** Completions (completed or partial) for a weekly habit in date's ISO week, excluding `date` itself. */
function weeklyCompletionsBefore(date: ISODate, logs: HabitLogLite[]): number {
  const weekStart = startOfIsoWeek(date);
  return logs.filter(
    (l) => l.log_date >= weekStart && l.log_date < date && (l.status === "completed" || l.status === "partial"),
  ).length;
}

/**
 * Should this habit appear on `date`'s list? For weekly habits: only while
 * the weekly target is not yet met (or it was logged on `date`).
 */
export function isHabitDueOn(habit: HabitSchedule, date: ISODate, logs: HabitLogLite[]): boolean {
  if (!isHabitScheduledOn(habit, date)) return false;
  if (habit.frequency !== "weekly") return true;
  const loggedToday = logs.some((l) => l.log_date === date);
  if (loggedToday) return true;
  return weeklyCompletionsBefore(date, logs) < (habit.times_per_week ?? 1);
}

/**
 * Current streak. For daily / weekdays / custom habits: consecutive scheduled
 * days completed (partial counts). Skipped and N/A days are neutral: they
 * neither break nor extend a streak. An unlogged `today` does not break it.
 * For weekly habits the streak is in weeks that met the weekly target.
 */
export function currentStreak(habit: HabitSchedule, logs: HabitLogLite[], today: ISODate): number {
  const byDate = new Map(logs.map((l) => [l.log_date, l.status]));

  if (habit.frequency === "weekly") {
    const target = habit.times_per_week ?? 1;
    let streak = 0;
    let weekStart = startOfIsoWeek(today);
    const countWeek = (start: ISODate) => {
      let n = 0;
      for (let i = 0; i < 7; i++) {
        const s = byDate.get(addDays(start, i));
        if (s === "completed" || s === "partial") n++;
      }
      return n;
    };
    // The current week counts only once its target is met.
    if (countWeek(weekStart) >= target) streak++;
    weekStart = addDays(weekStart, -7);
    while (weekStart >= startOfIsoWeek(habit.start_date) && countWeek(weekStart) >= target) {
      streak++;
      weekStart = addDays(weekStart, -7);
    }
    return streak;
  }

  let streak = 0;
  let date = today;
  for (let i = 0; i < 730 && date >= habit.start_date; i++, date = addDays(date, -1)) {
    if (!isHabitScheduledOn(habit, date)) continue;
    const status = byDate.get(date);
    if (status === "completed" || status === "partial") streak++;
    else if (status === "skipped" || status === "not_applicable") continue;
    else if (date === today) continue; // still pending today
    else break;
  }
  return streak;
}

export interface CompletionSummary {
  due: number;
  completed: number;
  partial: number;
  excused: number; // skipped + not applicable
  pending: number;
  /** 0-100, or null when nothing countable was due. */
  rate: number | null;
}

/** Completion for one day across many habits. Unlogged habits count as pending (0 credit). */
export function dayCompletion(
  habits: (HabitSchedule & { id: string })[],
  logsByHabit: Map<string, HabitLogLite[]>,
  date: ISODate,
): CompletionSummary {
  const summary: CompletionSummary = { due: 0, completed: 0, partial: 0, excused: 0, pending: 0, rate: null };
  let credit = 0;
  for (const habit of habits) {
    const logs = logsByHabit.get(habit.id) ?? [];
    if (!isHabitDueOn(habit, date, logs)) continue;
    summary.due++;
    const status = logs.find((l) => l.log_date === date)?.status;
    if (status === undefined) summary.pending++;
    else if (status === "completed") summary.completed++;
    else if (status === "partial") summary.partial++;
    else summary.excused++;
    const c = status === undefined ? 0 : statusCredit(status);
    if (c !== null) credit += c;
  }
  const countable = summary.due - summary.excused;
  summary.rate = countable > 0 ? Math.round((credit / countable) * 100) : null;
  return summary;
}
