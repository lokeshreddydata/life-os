import { addDays, dateRange, daysBetween, type ISODate } from "./dates";

/* ------------------------------------------------------------------ nutrition */

export interface MealLite {
  log_date: ISODate;
  calories: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
}

export interface NutritionTotals {
  meals: number;
  /** Null when no meal that day has a calorie value: unknown is not zero. */
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  /** Meals without a calorie value, so totals may be incomplete. */
  mealsWithoutCalories: number;
}

const sumKnown = (xs: (number | null)[]) => {
  const known = xs.filter((x): x is number => x !== null && Number.isFinite(x));
  return known.length ? known.reduce((a, b) => a + Number(b), 0) : null;
};

export function nutritionTotals(meals: MealLite[]): NutritionTotals {
  return {
    meals: meals.length,
    calories: sumKnown(meals.map((m) => m.calories)),
    protein: sumKnown(meals.map((m) => (m.protein_g === null ? null : Number(m.protein_g)))),
    carbs: sumKnown(meals.map((m) => (m.carbs_g === null ? null : Number(m.carbs_g)))),
    fat: sumKnown(meals.map((m) => (m.fat_g === null ? null : Number(m.fat_g)))),
    mealsWithoutCalories: meals.filter((m) => m.calories === null).length,
  };
}

/** Share of calories from each macro (4/4/9 kcal per g), when all three are known. */
export function macroSplit(t: Pick<NutritionTotals, "protein" | "carbs" | "fat">): { protein: number; carbs: number; fat: number } | null {
  if (t.protein === null || t.carbs === null || t.fat === null) return null;
  const kcal = t.protein * 4 + t.carbs * 4 + t.fat * 9;
  if (kcal <= 0) return null;
  return {
    protein: Math.round(((t.protein * 4) / kcal) * 100),
    carbs: Math.round(((t.carbs * 4) / kcal) * 100),
    fat: Math.round(((t.fat * 9) / kcal) * 100),
  };
}

/* ------------------------------------------------------------------ discipline */

export type DisciplineMode = "reduce" | "abstain" | "track";

export interface DisciplineLogLite {
  log_date: ISODate;
  quantity: number;
  is_relapse: boolean;
}

export interface DisciplineTrackerLite {
  goal_mode: DisciplineMode;
  daily_limit: number | null;
  started_on: ISODate;
}

/**
 * Days in a row, ending today, that met the tracker's goal.
 * - abstain: days since the last setback (a relapse or any quantity > 0), counted from the start date.
 * - reduce: consecutive logged days at or under the daily limit; an unlogged day ends the run
 *   (we don't assume it went well).
 * - track: no streak.
 */
export function disciplineStreak(tracker: DisciplineTrackerLite, logs: DisciplineLogLite[], today: ISODate): number | null {
  if (tracker.goal_mode === "track") return null;
  if (tracker.goal_mode === "abstain") {
    const setbacks = logs.filter((l) => l.is_relapse || Number(l.quantity) > 0).map((l) => l.log_date).filter((d) => d <= today).sort();
    const last = setbacks[setbacks.length - 1];
    const from = last ? addDays(last, 1) : tracker.started_on;
    // Counts today as day N in progress; a setback today resets to 0.
    return from > today ? 0 : daysBetween(from, today) + 1;
  }
  if (tracker.daily_limit === null) return null;
  const byDate = dailyTotals(logs);
  let streak = 0;
  // Today counts if logged; if not logged yet, start from yesterday so the run isn't broken mid-day.
  let d = byDate.has(today) ? today : addDays(today, -1);
  while (d >= tracker.started_on) {
    const total = byDate.get(d);
    if (total === undefined || total > tracker.daily_limit) break;
    streak += 1;
    d = addDays(d, -1);
  }
  return streak;
}

export function dailyTotals(logs: DisciplineLogLite[]): Map<ISODate, number> {
  const m = new Map<ISODate, number>();
  for (const l of logs) m.set(l.log_date, (m.get(l.log_date) ?? 0) + Number(l.quantity));
  return m;
}

/** Longest abstinence run (days) between start and today. */
export function longestAbstinence(tracker: DisciplineTrackerLite, logs: DisciplineLogLite[], today: ISODate): number {
  const setbacks = [...new Set(logs.filter((l) => l.is_relapse || Number(l.quantity) > 0).map((l) => l.log_date))].filter((d) => d >= tracker.started_on && d <= today).sort();
  let best = 0;
  let from = tracker.started_on;
  for (const s of setbacks) {
    best = Math.max(best, daysBetween(from, s));
    from = addDays(s, 1);
  }
  if (from <= today) best = Math.max(best, daysBetween(from, today) + 1);
  return best;
}

/** Weekly totals for the last `weeks` 7-day blocks ending today (oldest first). Null for weeks with no logs. */
export function weeklyTotals(logs: DisciplineLogLite[], today: ISODate, weeks: number): { weekEnding: ISODate; total: number | null }[] {
  const byDate = dailyTotals(logs);
  const out: { weekEnding: ISODate; total: number | null }[] = [];
  for (let w = weeks - 1; w >= 0; w--) {
    const end = addDays(today, -7 * w);
    const days = dateRange(addDays(end, -6), end);
    const logged = days.filter((d) => byDate.has(d));
    out.push({ weekEnding: end, total: logged.length ? logged.reduce((a, d) => a + byDate.get(d)!, 0) : null });
  }
  return out;
}

/** Supportive message after a setback. Never shaming. */
export function setbackMessage(previousStreak: number): string {
  if (previousStreak >= 7) return `You had ${previousStreak} days before this. That progress still counts, and today is a fresh start.`;
  return "A setback is part of change, not the end of it. Noticing it is a step forward.";
}

/** Safety notes for categories where stopping suddenly can be risky. Not medical advice. */
export function disciplineSafetyNote(category: string): string | null {
  if (category === "alcohol")
    return "If you drink heavily every day, stopping suddenly can be dangerous. Talk to a doctor before you stop, so you can do it safely.";
  if (category === "cannabis" || category === "smoking")
    return "Cravings and poor sleep are common when cutting down. A doctor or a local quit service can help with support and options.";
  return null;
}

/* ------------------------------------------------------------------ goals */

/** Days left until a goal's target date; negative when overdue. Null without a date. */
export function daysLeft(targetDate: ISODate | null, today: ISODate): number | null {
  return targetDate ? daysBetween(today, targetDate) : null;
}

/**
 * Suggested progress from linked work: the average of linked habit
 * consistency (0-100) and task completion (0-100), using whichever exist.
 */
export function suggestedGoalProgress(habitRates: (number | null)[], tasks: { done: number; total: number }): number | null {
  const parts: number[] = [];
  const rates = habitRates.filter((r): r is number => r !== null);
  if (rates.length) parts.push(rates.reduce((a, b) => a + b, 0) / rates.length);
  if (tasks.total > 0) parts.push((tasks.done / tasks.total) * 100);
  return parts.length ? Math.round(parts.reduce((a, b) => a + b, 0) / parts.length) : null;
}

/* ------------------------------------------------------------------ journal */

/** Consecutive days with at least one entry, ending today or yesterday. */
export function journalStreak(entryDates: ISODate[], today: ISODate): number {
  const set = new Set(entryDates);
  let d = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(d)) {
    n += 1;
    d = addDays(d, -1);
  }
  return n;
}
