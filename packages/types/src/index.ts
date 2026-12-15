/**
 * Shared LIFEOS types.
 *
 * `Database` is generated from the local Supabase schema with
 * `pnpm db:types`; never edit database.generated.ts by hand.
 */
import type { Database } from "./database.generated";

export type { Database, Json } from "./database.generated";

type PublicSchema = Database["public"];
export type TableName = keyof PublicSchema["Tables"];
export type Row<T extends TableName> = PublicSchema["Tables"][T]["Row"];
export type Insert<T extends TableName> = PublicSchema["Tables"][T]["Insert"];
export type Update<T extends TableName> = PublicSchema["Tables"][T]["Update"];

export type Profile = Row<"profiles">;
export type Habit = Row<"habits">;
export type HabitLog = Row<"habit_logs">;
export type HealthMetric = Row<"health_metrics">;
export type SleepLog = Row<"sleep_logs">;
export type WaterLog = Row<"water_logs">;
export type MealLog = Row<"meal_logs">;
export type WorkoutLog = Row<"workout_logs">;
export type MoodLog = Row<"mood_logs">;
export type Goal = Row<"goals">;
export type DailyTask = Row<"daily_tasks">;

export const HABIT_CATEGORIES = [
  "health",
  "fitness",
  "mental_wellness",
  "productivity",
  "discipline",
  "learning",
  "personal_development",
] as const;
export type HabitCategory = (typeof HABIT_CATEGORIES)[number];

export const HABIT_CATEGORY_LABELS: Record<HabitCategory, string> = {
  health: "Health",
  fitness: "Fitness",
  mental_wellness: "Mental wellness",
  productivity: "Productivity",
  discipline: "Discipline",
  learning: "Learning",
  personal_development: "Personal development",
};

export const HABIT_FREQUENCIES = ["daily", "weekdays", "weekly", "custom"] as const;
export type HabitFrequency = (typeof HABIT_FREQUENCIES)[number];

export const HABIT_FREQUENCY_LABELS: Record<HabitFrequency, string> = {
  daily: "Every day",
  weekdays: "Specific weekdays",
  weekly: "Times per week",
  custom: "Every N days",
};

export const HABIT_LOG_STATUSES = ["completed", "partial", "skipped", "not_applicable"] as const;
export type HabitLogStatus = (typeof HABIT_LOG_STATUSES)[number];

export const HABIT_LOG_STATUS_LABELS: Record<HabitLogStatus, string> = {
  completed: "Done",
  partial: "Partly",
  skipped: "Skipped",
  not_applicable: "N/A",
};

/** ISO weekday numbers: 1 = Monday ... 7 = Sunday. */
export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;
export const WEEKDAY_SHORT_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

export const SCORE_CATEGORIES = ["habits", "activity", "sleep", "nutrition", "mental", "personal"] as const;
export type ScoreCategory = (typeof SCORE_CATEGORIES)[number];
export type ScoreWeights = Record<ScoreCategory, number>;

export const DEFAULT_SCORE_WEIGHTS: ScoreWeights = {
  habits: 30,
  activity: 20,
  sleep: 20,
  nutrition: 15,
  mental: 10,
  personal: 5,
};

export const SCORE_CATEGORY_LABELS: Record<ScoreCategory, string> = {
  habits: "Habits",
  activity: "Physical activity",
  sleep: "Sleep",
  nutrition: "Nutrition & hydration",
  mental: "Mental wellness",
  personal: "Personal development",
};

export const UNIT_SYSTEMS = ["metric", "imperial"] as const;
export type UnitSystem = (typeof UNIT_SYSTEMS)[number];
