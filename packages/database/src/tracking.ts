import { buildSleepWindow } from "@lifeos/business-logic";
import { check, DataError, requireUserId, type LifeosClient } from "./client";

export async function addWater(client: LifeosClient, amountMl: number, logDate: string) {
  const userId = await requireUserId(client);
  return check(
    await client.from("water_logs").insert({ user_id: userId, amount_ml: amountMl, log_date: logDate }).select("*").single(),
  );
}

/** Removes the most recent water entry for a date (undo). */
export async function undoLastWater(client: LifeosClient, logDate: string) {
  const last = check(
    await client.from("water_logs").select("id").eq("log_date", logDate).order("logged_at", { ascending: false }).limit(1),
  );
  if (last[0]) check(await client.from("water_logs").delete().eq("id", last[0].id));
}

/** Appends a measurement. Measurements are never overwritten. */
export async function addHealthMetric(
  client: LifeosClient,
  input: {
    metricType:
      | "weight_kg"
      | "steps"
      | "height_cm"
      | "resting_heart_rate_bpm"
      | "exercise_minutes"
      | "blood_pressure_mmhg"
      | "waist_cm"
      | "hips_cm"
      | "chest_cm"
      | "arm_cm"
      | "thigh_cm"
      | "neck_cm"
      | "body_fat_pct";
    value: number;
    /** Diastolic for blood pressure. */
    valueSecondary?: number | null;
    note?: string | null;
    unit?: string;
    logDate: string;
    isEstimated?: boolean;
  },
) {
  const userId = await requireUserId(client);
  return check(
    await client
      .from("health_metrics")
      .insert({
        user_id: userId,
        metric_type: input.metricType,
        value: input.value,
        value_secondary: input.valueSecondary ?? null,
        note: input.note ?? null,
        unit: input.unit ?? null,
        log_date: input.logDate,
        is_estimated: input.isEstimated ?? false,
        source: "manual",
      })
      .select("*")
      .single(),
  );
}

export async function addWorkout(
  client: LifeosClient,
  input: { workoutType: string; durationMinutes: number; intensity?: "low" | "moderate" | "high" | null; logDate: string },
) {
  const userId = await requireUserId(client);
  return check(
    await client
      .from("workout_logs")
      .insert({
        user_id: userId,
        workout_type: input.workoutType,
        duration_minutes: input.durationMinutes,
        intensity: input.intensity ?? null,
        log_date: input.logDate,
      })
      .select("*")
      .single(),
  );
}

export async function logSleep(
  client: LifeosClient,
  input: { wakeDate: string; bedtime: string; wakeTime: string; quality?: number | null; notes?: string | null },
  timezone: string,
) {
  const userId = await requireUserId(client);
  const window = buildSleepWindow(input.wakeDate, input.bedtime, input.wakeTime, timezone);
  if (!window) throw new DataError("That sleep window doesn't look right. Check the times.");
  return check(
    await client
      .from("sleep_logs")
      .insert({
        user_id: userId,
        bedtime: window.bedtime.toISOString(),
        wake_time: window.wakeTime.toISOString(),
        sleep_date: input.wakeDate,
        quality: input.quality ?? null,
        notes: input.notes ?? null,
      })
      .select("*")
      .single(),
  );
}

/** One mood check-in per day; a second check-in the same day updates it. */
export async function upsertMood(
  client: LifeosClient,
  input: { logDate: string; mood: number; stress?: number | null; energy?: number | null; meditationMinutes?: number | null; notes?: string | null },
) {
  const userId = await requireUserId(client);
  return check(
    await client
      .from("mood_logs")
      .upsert(
        {
          user_id: userId,
          log_date: input.logDate,
          mood: input.mood,
          stress: input.stress ?? null,
          energy: input.energy ?? null,
          meditation_minutes: input.meditationMinutes ?? null,
          notes: input.notes ?? null,
        },
        { onConflict: "user_id,log_date" },
      )
      .select("*")
      .single(),
  );
}

export async function createTask(
  client: LifeosClient,
  input: { title: string; dueDate?: string | null; priority?: "low" | "medium" | "high"; goalId?: string | null },
) {
  const userId = await requireUserId(client);
  return check(
    await client
      .from("daily_tasks")
      .insert({
        user_id: userId,
        title: input.title,
        due_date: input.dueDate ?? null,
        priority: input.priority ?? "medium",
        goal_id: input.goalId ?? null,
      })
      .select("*")
      .single(),
  );
}

export async function setTaskDone(client: LifeosClient, id: string, done: boolean) {
  check(
    await client
      .from("daily_tasks")
      .update({ status: done ? "done" : "todo", completed_at: done ? new Date().toISOString() : null })
      .eq("id", id),
  );
}

export async function deleteTask(client: LifeosClient, id: string) {
  check(await client.from("daily_tasks").delete().eq("id", id));
}
