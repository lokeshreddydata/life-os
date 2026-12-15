import type { Habit, HabitLog, HabitLogStatus } from "@lifeos/types";
import type { HabitInput } from "@lifeos/validation";
import { check, checkMaybe, requireUserId, type LifeosClient } from "./client";

function toRow(input: HabitInput) {
  return {
    name: input.name,
    description: input.description ?? null,
    category: input.category,
    frequency: input.frequency,
    weekdays: input.frequency === "weekdays" ? [...new Set(input.weekdays)].sort() : [],
    times_per_week: input.frequency === "weekly" ? (input.timesPerWeek ?? null) : null,
    interval_days: input.frequency === "custom" ? (input.intervalDays ?? null) : null,
    target_value: input.targetValue ?? null,
    target_unit: input.targetUnit ?? null,
    reminder_enabled: input.reminderEnabled,
    reminder_time: input.reminderEnabled ? (input.reminderTime ?? null) : null,
    // Only touch the goal link when the caller sets it, so editing a habit keeps its goal.
    ...(input.goalId !== undefined ? { goal_id: input.goalId } : {}),
    ...(input.startDate ? { start_date: input.startDate } : {}),
  };
}

export async function listHabits(client: LifeosClient, opts: { includeArchived?: boolean } = {}): Promise<Habit[]> {
  let q = client.from("habits").select("*").order("sort_order").order("created_at");
  if (!opts.includeArchived) q = q.eq("is_archived", false);
  return check(await q);
}

export async function getHabit(client: LifeosClient, id: string): Promise<Habit | null> {
  return checkMaybe(await client.from("habits").select("*").eq("id", id).maybeSingle());
}

export async function createHabit(client: LifeosClient, input: HabitInput, today: string): Promise<Habit> {
  const userId = await requireUserId(client);
  const { count } = await client.from("habits").select("id", { count: "exact", head: true });
  return check(
    await client
      .from("habits")
      .insert({ user_id: userId, start_date: today, sort_order: count ?? 0, ...toRow(input) })
      .select("*")
      .single(),
  );
}

export async function updateHabit(client: LifeosClient, id: string, input: HabitInput): Promise<Habit> {
  return check(await client.from("habits").update(toRow(input)).eq("id", id).select("*").single());
}

/** Archiving hides a habit but keeps its full history. */
export async function setHabitArchived(client: LifeosClient, id: string, archived: boolean) {
  check(
    await client
      .from("habits")
      .update({ is_archived: archived, archived_at: archived ? new Date().toISOString() : null })
      .eq("id", id),
  );
}

/** Permanently deletes a habit and its log history. */
export async function deleteHabit(client: LifeosClient, id: string) {
  check(await client.from("habits").delete().eq("id", id));
}

/** Records the status for a habit on a date. One entry per habit per date (upsert). */
export async function setHabitLog(
  client: LifeosClient,
  input: { habitId: string; logDate: string; status: HabitLogStatus; value?: number | null; note?: string | null },
): Promise<HabitLog> {
  const userId = await requireUserId(client);
  return check(
    await client
      .from("habit_logs")
      .upsert(
        {
          user_id: userId,
          habit_id: input.habitId,
          log_date: input.logDate,
          status: input.status,
          value: input.value ?? null,
          note: input.note ?? null,
        },
        { onConflict: "habit_id,log_date" },
      )
      .select("*")
      .single(),
  );
}

export async function clearHabitLog(client: LifeosClient, habitId: string, logDate: string) {
  check(await client.from("habit_logs").delete().eq("habit_id", habitId).eq("log_date", logDate));
}

export async function listHabitLogs(client: LifeosClient, from: string, to: string): Promise<HabitLog[]> {
  return check(
    await client.from("habit_logs").select("*").gte("log_date", from).lte("log_date", to).order("log_date"),
  );
}
