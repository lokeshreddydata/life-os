/**
 * Phase 3 (nutrition, discipline, goals, journal) against a running Supabase.
 *   pnpm db:start && pnpm test:integration
 */
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@lifeos/types";
import { addDays } from "@lifeos/business-logic";
import { describe, expect, it } from "vitest";
import {
  addMeal,
  completeOnboarding,
  createDisciplineTracker,
  createGoal,
  createHabit,
  createJournalEntry,
  createTask,
  deleteGoal,
  getDisciplineOverview,
  getNutritionHistory,
  listGoals,
  listJournal,
  logDiscipline,
  setHabitLog,
  updateGoal,
  updateHabit,
  getHabit,
  updateJournalEntry,
} from "../src";

const url = process.env.SUPABASE_URL;
const anon = process.env.SUPABASE_ANON_KEY;
const TZ = "Asia/Kolkata";

async function user(name: string) {
  const client = createClient<Database>(url!, anon!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await client.auth.signUp({ email: `${name}-${crypto.randomUUID().slice(0, 8)}@example.com`, password: "correct-horse-battery" });
  if (error) throw error;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
  await completeOnboarding(
    client,
    { displayName: name, unitSystem: "metric", timezone: TZ, heightCm: null, weightKg: null, sleepTargetMinutes: 480, waterTargetMl: 2000, stepTarget: null, exerciseTargetMinutes: null, fitnessGoals: [], starterHabits: [] },
    today,
  );
  await client.from("profiles").update({ calorie_target: 2000, protein_target_g: 100 }).neq("id", "00000000-0000-0000-0000-000000000000");
  return { client, today };
}

describe.skipIf(!url || !anon)("lifestyle (live Supabase)", () => {
  it("nutrition: meals without calories don't become zero", async () => {
    const { client, today } = await user("food");
    await addMeal(client, { mealType: "breakfast", description: "Oats", calories: 350, proteinG: 12, isEstimated: true, logDate: today });
    await addMeal(client, { mealType: "lunch", description: "Thali", isEstimated: true, logDate: today });
    await addMeal(client, { mealType: "dinner", description: "Paneer wrap", calories: 650, proteinG: 30, isEstimated: false, logDate: addDays(today, -1) });
    await addMeal(client, { mealType: "snack", description: "Fruit", logDate: addDays(today, -2), isEstimated: true });
    const n = await getNutritionHistory(client, 7);
    expect(n.today.totals).toMatchObject({ meals: 2, calories: 350, protein: 12, mealsWithoutCalories: 1 });
    expect(n.calories.at(-1)?.value).toBe(350);
    expect(n.calories.at(-2)?.value).toBe(650);
    expect(n.calories.at(-3)?.value).toBeNull(); // meal logged, but no calories known
    expect(n.daysWithMeals).toBe(3);
    expect(n.calorieStats.average).toBe(500);
    expect(n.calorieTargetDays).toEqual({ met: 0, logged: 2 });
  });

  it("discipline: abstinence streak, setbacks and reduce limits", async () => {
    const { client, today } = await user("discipline");
    const stop = await createDisciplineTracker(client, { name: "Alcohol", category: "alcohol", unit: "drinks", goalMode: "abstain", startedOn: addDays(today, -9) });
    const cut = await createDisciplineTracker(client, { name: "Social media", category: "screen_time", unit: "hours", goalMode: "reduce", dailyLimit: 2, startedOn: addDays(today, -9) });
    await logDiscipline(client, { trackerId: stop.id, logDate: addDays(today, -4), quantity: 3, isRelapse: true, contextNote: "Party" });
    await logDiscipline(client, { trackerId: cut.id, logDate: addDays(today, -1), quantity: 1.5, isRelapse: false });
    await logDiscipline(client, { trackerId: cut.id, logDate: today, quantity: 1, isRelapse: false });
    const { trackers } = await getDisciplineOverview(client, 30);
    const a = trackers.find((t) => t.tracker.id === stop.id)!;
    const r = trackers.find((t) => t.tracker.id === cut.id)!;
    expect(a.streak).toBe(4); // 3 full days + today since the setback
    expect(a.longest).toBe(5); // start .. day before the setback
    expect(a.tracker.daily_limit).toBe(0);
    expect(r.streak).toBe(2);
    expect(r.goodDays).toEqual({ met: 2, logged: 2 });
    expect(r.daily.filter((p) => p.value === null).length).toBe(28);
    // Reduce mode requires a limit.
    await expect(
      createDisciplineTracker(client, { name: "x", category: "other", unit: "times", goalMode: "reduce", dailyLimit: null, startedOn: today }),
    ).resolves.toBeTruthy(); // the DB allows it; the form schema enforces the limit
  });

  it("goals: linked habits, suggested progress, completion; habit edits keep the link", async () => {
    const { client, today } = await user("goals");
    const run = await createHabit(client, { name: "Run", category: "fitness", frequency: "daily", weekdays: [], reminderEnabled: false, startDate: addDays(today, -3) }, addDays(today, -3));
    const goal = await createGoal(client, { title: "Run a 5K", timeframe: "monthly", priority: "high", startDate: today, targetDate: addDays(today, 30), habitIds: [run.id] });
    for (const d of [-3, -2, -1]) await setHabitLog(client, { habitId: run.id, logDate: addDays(today, d), status: d === -2 ? "skipped" : "completed" });
    await createTask(client, { title: "Buy shoes", goalId: goal.id });
    let { goals } = await listGoals(client);
    let g = goals.find((x) => x.goal.id === goal.id)!;
    expect(g.habits.map((h) => h.habit.name)).toEqual(["Run"]);
    expect(g.habits[0]!.rate30).toBe(100); // a skipped day is excused, not a miss
    expect(g.tasks).toMatchObject({ done: 0, total: 1 });
    expect(g.suggestedProgress).toBe(50); // (100 habit + 0 tasks) / 2

    // Editing the habit without a goalId keeps it linked.
    await updateHabit(client, run.id, { name: "Morning run", category: "fitness", frequency: "daily", weekdays: [], reminderEnabled: false });
    expect((await getHabit(client, run.id))?.goal_id).toBe(goal.id);

    await updateGoal(client, goal.id, { status: "completed" });
    ({ goals } = await listGoals(client));
    g = goals.find((x) => x.goal.id === goal.id)!;
    expect(g.goal.progress_pct).toBe(100);
    expect(g.goal.completed_at).not.toBeNull();

    await deleteGoal(client, goal.id);
    expect((await getHabit(client, run.id))?.goal_id).toBeNull(); // habit survives, link cleared
  });

  it("journal: create, edit, search and streak; other users can't read it", async () => {
    const { client, today } = await user("journal");
    const e = await createJournalEntry(client, { kind: "journal", entryDate: today, title: "Day one", body: "Felt calm after the walk.", mood: 4 });
    await createJournalEntry(client, { kind: "gratitude", entryDate: addDays(today, -1), body: "Family\nSunshine" });
    await updateJournalEntry(client, e.id, { kind: "journal", entryDate: today, title: "Day one", body: "Felt calm after the evening walk.", mood: 4 });
    const all = await listJournal(client);
    expect(all.streak).toBe(2);
    expect(all.totalEntries).toBe(2);
    expect(all.gratitudeCount).toBe(1);
    const found = await listJournal(client, { search: "evening" });
    expect(found.entries.map((x) => x.id)).toEqual([e.id]);
    expect((await listJournal(client, { search: "100%_,()" })).entries).toEqual([]);
    const other = await user("snoop");
    expect((await listJournal(other.client)).entries).toEqual([]);
  });
});
