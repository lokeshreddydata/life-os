import {
  addDays,
  dailySeries,
  dailyTotals,
  dateRange,
  daysMeetingTarget,
  disciplineStreak,
  isHabitDueOn,
  journalStreak,
  longestAbstinence,
  nutritionTotals,
  seriesStats,
  statusCredit,
  suggestedGoalProgress,
  weeklyTotals,
  type NutritionTotals,
  type SeriesPoint,
  type SeriesStats,
} from "@lifeos/business-logic";
import type { DailyTask, Goal, Habit, Row } from "@lifeos/types";
import type { DisciplineLogInput, DisciplineTrackerInput, GoalInput, JournalInput, MealInput } from "@lifeos/validation";
import { check, checkMaybe, DataError, requireUserId, type LifeosClient } from "./client";
import { rangeEndingToday, type HistoryRange } from "./history";
import { getProfile } from "./profile";

type MealLog = Row<"meal_logs">;
type DisciplineTracker = Row<"discipline_trackers">;
type DisciplineLog = Row<"discipline_logs">;
type Journal = Row<"journals">;

async function profileOrThrow(client: LifeosClient) {
  const p = await getProfile(client);
  if (!p) throw new DataError("Profile not found");
  return p;
}

// ================================================================= nutrition

export async function addMeal(client: LifeosClient, input: MealInput) {
  const userId = await requireUserId(client);
  return check(
    await client
      .from("meal_logs")
      .insert({
        user_id: userId,
        meal_type: input.mealType,
        description: input.description,
        calories: input.calories ?? null,
        protein_g: input.proteinG ?? null,
        carbs_g: input.carbsG ?? null,
        fat_g: input.fatG ?? null,
        is_estimated: input.isEstimated,
        notes: input.notes ?? null,
        log_date: input.logDate,
      })
      .select("*")
      .single(),
  );
}

export async function deleteMeal(client: LifeosClient, id: string) {
  check(await client.from("meal_logs").delete().eq("id", id));
}

export interface NutritionHistory {
  range: HistoryRange;
  calorieTarget: number | null;
  proteinTarget: number | null;
  /** Known calories per day; null when no meal that day has calories. */
  calories: SeriesPoint[];
  protein: SeriesPoint[];
  calorieStats: SeriesStats;
  proteinStats: SeriesStats;
  /** Days with any meal logged. */
  daysWithMeals: number;
  /** Logged days within ±10% of the calorie target. */
  calorieTargetDays: { met: number; logged: number } | null;
  proteinTargetDays: { met: number; logged: number } | null;
  today: { meals: MealLog[]; totals: NutritionTotals };
  entries: MealLog[];
}

export async function getNutritionHistory(client: LifeosClient, days: number): Promise<NutritionHistory> {
  const profile = await profileOrThrow(client);
  const range = rangeEndingToday(profile.timezone, days);
  const rows = check(
    await client.from("meal_logs").select("*").gte("log_date", range.from).lte("log_date", range.to).order("logged_at", { ascending: true }),
  );
  const calories = dailySeries(range.from, range.to, rows.filter((r) => r.calories !== null).map((r) => ({ date: r.log_date, value: r.calories! })), "sum");
  const protein = dailySeries(range.from, range.to, rows.filter((r) => r.protein_g !== null).map((r) => ({ date: r.log_date, value: Number(r.protein_g) })), "sum");
  const target = profile.calorie_target;
  const loggedCal = calories.filter((p) => p.value !== null);
  const todayMeals = rows.filter((r) => r.log_date === range.to);
  return {
    range,
    calorieTarget: target,
    proteinTarget: profile.protein_target_g,
    calories,
    protein,
    calorieStats: seriesStats(calories),
    proteinStats: seriesStats(protein),
    daysWithMeals: new Set(rows.map((r) => r.log_date)).size,
    calorieTargetDays: target ? { met: loggedCal.filter((p) => Math.abs((p.value as number) - target) <= target * 0.1).length, logged: loggedCal.length } : null,
    proteinTargetDays: daysMeetingTarget(protein, profile.protein_target_g),
    today: { meals: todayMeals, totals: nutritionTotals(todayMeals) },
    entries: [...rows].reverse(),
  };
}

// ================================================================= discipline

export async function createDisciplineTracker(client: LifeosClient, input: DisciplineTrackerInput) {
  const userId = await requireUserId(client);
  return check(
    await client
      .from("discipline_trackers")
      .insert({
        user_id: userId,
        name: input.name,
        category: input.category,
        unit: input.unit,
        goal_mode: input.goalMode,
        daily_limit: input.goalMode === "reduce" ? (input.dailyLimit ?? null) : input.goalMode === "abstain" ? 0 : null,
        started_on: input.startedOn,
      })
      .select("*")
      .single(),
  );
}

export async function setDisciplineTrackerActive(client: LifeosClient, id: string, active: boolean) {
  check(await client.from("discipline_trackers").update({ is_active: active }).eq("id", id));
}

export async function deleteDisciplineTracker(client: LifeosClient, id: string) {
  check(await client.from("discipline_trackers").delete().eq("id", id));
}

export async function logDiscipline(client: LifeosClient, input: DisciplineLogInput) {
  const userId = await requireUserId(client);
  return check(
    await client
      .from("discipline_logs")
      .insert({
        user_id: userId,
        tracker_id: input.trackerId,
        log_date: input.logDate,
        quantity: input.quantity,
        is_relapse: input.isRelapse,
        context_note: input.contextNote ?? null,
      })
      .select("*")
      .single(),
  );
}

export async function deleteDisciplineLog(client: LifeosClient, id: string) {
  check(await client.from("discipline_logs").delete().eq("id", id));
}

export interface TrackerView {
  tracker: DisciplineTracker;
  streak: number | null;
  longest: number | null;
  todayTotal: number | null;
  /** Daily totals over the range; null where nothing was logged. */
  daily: SeriesPoint[];
  weekly: { weekEnding: string; total: number | null }[];
  /** Logged days within the limit (reduce) or without a setback (abstain). */
  goodDays: { met: number; logged: number } | null;
  recent: DisciplineLog[];
}

export async function getDisciplineOverview(client: LifeosClient, days: number): Promise<{ range: HistoryRange; trackers: TrackerView[] }> {
  const profile = await profileOrThrow(client);
  const range = rangeEndingToday(profile.timezone, days);
  const [trackersR, logsR] = await Promise.all([
    client.from("discipline_trackers").select("*").order("is_active", { ascending: false }).order("created_at"),
    // Streaks look back further than the chart range.
    client.from("discipline_logs").select("*").gte("log_date", addDays(range.to, -730)).lte("log_date", range.to).order("logged_at", { ascending: true }),
  ]);
  const trackers = check(trackersR);
  const logs = check(logsR);
  return {
    range,
    trackers: trackers.map((tracker) => {
      const own = logs.filter((l) => l.tracker_id === tracker.id).map((l) => ({ ...l, quantity: Number(l.quantity) }));
      const totals = dailyTotals(own);
      const daily = dateRange(range.from, range.to).map((date) => ({ date, value: totals.has(date) ? totals.get(date)! : null }));
      const mode = tracker.goal_mode as "reduce" | "abstain" | "track";
      const lite = { goal_mode: mode, daily_limit: tracker.daily_limit === null ? null : Number(tracker.daily_limit), started_on: tracker.started_on };
      const logged = daily.filter((p) => p.value !== null);
      const relapseDays = new Set(own.filter((l) => l.is_relapse).map((l) => l.log_date));
      let goodDays: { met: number; logged: number } | null = null;
      if (mode === "reduce" && lite.daily_limit !== null)
        goodDays = { met: logged.filter((p) => (p.value as number) <= lite.daily_limit! && !relapseDays.has(p.date)).length, logged: logged.length };
      if (mode === "abstain") goodDays = { met: logged.filter((p) => p.value === 0 && !relapseDays.has(p.date)).length, logged: logged.length };
      return {
        tracker,
        streak: tracker.is_active ? disciplineStreak(lite, own, range.to) : null,
        longest: mode === "abstain" ? longestAbstinence(lite, own, range.to) : null,
        todayTotal: totals.has(range.to) ? totals.get(range.to)! : null,
        daily,
        weekly: weeklyTotals(own, range.to, 8),
        goodDays,
        recent: own.filter((l) => l.log_date >= range.from).reverse().slice(0, 20),
      };
    }),
  };
}

// ================================================================= goals

export interface GoalView {
  goal: Goal;
  habits: { habit: Habit; rate30: number | null }[];
  tasks: { done: number; total: number; open: DailyTask[] };
  suggestedProgress: number | null;
}

function habitRate30(habit: Habit, logs: { log_date: string; status: string }[], today: string): number | null {
  let credit = 0;
  let countable = 0;
  const byDate = new Map(logs.map((l) => [l.log_date, l.status]));
  for (const date of dateRange(addDays(today, -29), today)) {
    const status = byDate.get(date) ?? null;
    const scheduled = isHabitDueOn({ ...habit, is_archived: false }, date, logs) || status !== null;
    if (!scheduled || (status === null && date === today)) continue;
    const c = status === null ? 0 : statusCredit(status);
    if (c === null) continue;
    credit += c;
    countable += 1;
  }
  return countable ? Math.round((credit / countable) * 100) : null;
}

export async function listGoals(client: LifeosClient): Promise<{ today: string; goals: GoalView[]; unlinkedHabits: Habit[] }> {
  const profile = await profileOrThrow(client);
  const today = rangeEndingToday(profile.timezone, 1).to;
  const [goalsR, habitsR, logsR, tasksR] = await Promise.all([
    client.from("goals").select("*").order("status").order("target_date", { ascending: true, nullsFirst: false }).order("created_at"),
    client.from("habits").select("*").eq("is_archived", false).order("sort_order"),
    client.from("habit_logs").select("habit_id, log_date, status").gte("log_date", addDays(today, -29)).lte("log_date", today),
    client.from("daily_tasks").select("*").not("goal_id", "is", null),
  ]);
  const goals = check(goalsR);
  const habits = check(habitsR);
  const logs = check(logsR);
  const tasks = check(tasksR);
  return {
    today,
    unlinkedHabits: habits.filter((h) => !h.goal_id),
    goals: goals.map((goal) => {
      const linked = habits.filter((h) => h.goal_id === goal.id).map((habit) => ({ habit, rate30: habitRate30(habit, logs.filter((l) => l.habit_id === habit.id), today) }));
      const own = tasks.filter((t) => t.goal_id === goal.id);
      const done = own.filter((t) => t.status === "done").length;
      return {
        goal,
        habits: linked,
        tasks: { done, total: own.length, open: own.filter((t) => t.status !== "done") },
        suggestedProgress: suggestedGoalProgress(linked.map((l) => l.rate30), { done, total: own.length }),
      };
    }),
  };
}

export async function createGoal(client: LifeosClient, input: GoalInput) {
  const userId = await requireUserId(client);
  const goal = check(
    await client
      .from("goals")
      .insert({
        user_id: userId,
        title: input.title,
        description: input.description ?? null,
        timeframe: input.timeframe,
        priority: input.priority,
        start_date: input.startDate,
        target_date: input.targetDate ?? null,
      })
      .select("*")
      .single(),
  );
  if (input.habitIds.length) check(await client.from("habits").update({ goal_id: goal.id }).in("id", input.habitIds));
  return goal;
}

export async function updateGoal(
  client: LifeosClient,
  id: string,
  patch: { status?: "active" | "completed" | "paused" | "abandoned"; progressPct?: number; title?: string; targetDate?: string | null },
) {
  const row: Partial<Goal> = {};
  if (patch.title !== undefined) row.title = patch.title;
  if (patch.targetDate !== undefined) row.target_date = patch.targetDate;
  if (patch.progressPct !== undefined) row.progress_pct = Math.max(0, Math.min(100, Math.round(patch.progressPct)));
  if (patch.status !== undefined) {
    row.status = patch.status;
    row.completed_at = patch.status === "completed" ? new Date().toISOString() : null;
    if (patch.status === "completed") row.progress_pct = 100;
  }
  check(await client.from("goals").update(row).eq("id", id));
}

export async function linkHabitToGoal(client: LifeosClient, habitId: string, goalId: string | null) {
  check(await client.from("habits").update({ goal_id: goalId }).eq("id", habitId));
}

export async function deleteGoal(client: LifeosClient, id: string) {
  // Linked habits and tasks keep existing; their goal link is cleared by the foreign key.
  check(await client.from("goals").delete().eq("id", id));
}

// ================================================================= journal

export async function createJournalEntry(client: LifeosClient, input: JournalInput) {
  const userId = await requireUserId(client);
  return check(
    await client
      .from("journals")
      .insert({ user_id: userId, kind: input.kind, entry_date: input.entryDate, title: input.title ?? null, body: input.body, mood: input.mood ?? null })
      .select("*")
      .single(),
  );
}

/** Journal entries are the user's own writing, so unlike measurements they can be edited. */
export async function updateJournalEntry(client: LifeosClient, id: string, input: JournalInput) {
  check(
    await client
      .from("journals")
      .update({ kind: input.kind, entry_date: input.entryDate, title: input.title ?? null, body: input.body, mood: input.mood ?? null })
      .eq("id", id),
  );
}

export async function deleteJournalEntry(client: LifeosClient, id: string) {
  check(await client.from("journals").delete().eq("id", id));
}

export async function getJournalEntry(client: LifeosClient, id: string): Promise<Journal | null> {
  return checkMaybe(await client.from("journals").select("*").eq("id", id).maybeSingle());
}

export interface JournalOverview {
  today: string;
  entries: Journal[];
  streak: number;
  totalEntries: number;
  gratitudeCount: number;
}

/** Lists entries, newest first. Search matches title or body (case-insensitive). */
export async function listJournal(
  client: LifeosClient,
  opts: { search?: string; kind?: "journal" | "gratitude"; limit?: number } = {},
): Promise<JournalOverview> {
  const profile = await profileOrThrow(client);
  const today = rangeEndingToday(profile.timezone, 1).to;
  let q = client.from("journals").select("*").order("entry_date", { ascending: false }).order("created_at", { ascending: false }).limit(opts.limit ?? 50);
  if (opts.kind) q = q.eq("kind", opts.kind);
  const term = opts.search?.trim().replace(/[%_,()]/g, " ").slice(0, 100);
  if (term) q = q.or(`title.ilike.%${term}%,body.ilike.%${term}%`);
  const [entriesR, datesR] = await Promise.all([
    q,
    client.from("journals").select("entry_date, kind").gte("entry_date", addDays(today, -400)),
  ]);
  const dates = check(datesR);
  return {
    today,
    entries: check(entriesR),
    streak: journalStreak(dates.map((d) => d.entry_date), today),
    totalEntries: dates.length,
    gratitudeCount: dates.filter((d) => d.kind === "gratitude").length,
  };
}
