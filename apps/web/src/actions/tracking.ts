"use server";
import { lbToKg, flOzToMl, localDate } from "@lifeos/business-logic";
import {
  addHealthMetric,
  addWater,
  addWorkout,
  clearHabitLog,
  createTask,
  deleteTask,
  logSleep,
  setHabitLog,
  setTaskDone,
  undoLastWater,
  upsertMood,
} from "@lifeos/database";
import type { HabitLogStatus } from "@lifeos/types";
import {
  exerciseLogSchema,
  fieldErrors,
  habitLogSchema,
  moodLogSchema,
  sleepLogSchema,
  stepsLogSchema,
  taskSchema,
  waterLogSchema,
  weightLogSchema,
} from "@lifeos/validation";
import { requireProfile } from "@/lib/auth";
import type { ActionState } from "./types";
import { mutate } from "./mutate";

export async function logHabitAction(habitId: string, status: HabitLogStatus | null): Promise<ActionState> {
  return mutate(async ({ supabase, today }) => {
    if (status === null) return clearHabitLog(supabase, habitId, today);
    const parsed = habitLogSchema.parse({ habitId, logDate: today, status });
    await setHabitLog(supabase, parsed);
  });
}

export async function addWaterAction(amount: number): Promise<ActionState> {
  return mutate(async ({ supabase, profile, today }) => {
    const ml = Math.round(profile.unit_system === "imperial" ? flOzToMl(amount) : amount);
    const parsed = waterLogSchema.parse({ amountMl: ml, logDate: today });
    await addWater(supabase, parsed.amountMl, parsed.logDate);
  });
}

export async function undoWaterAction(): Promise<ActionState> {
  return mutate(async ({ supabase, today }) => undoLastWater(supabase, today));
}

export async function logWeightAction(_: ActionState, form: FormData): Promise<ActionState> {
  const raw = Number(form.get("weight"));
  const ctx = await requireProfile();
  const kg = ctx.profile.unit_system === "imperial" ? lbToKg(raw) : raw;
  const parsed = weightLogSchema.safeParse({ weightKg: Math.round(kg * 10) / 10, logDate: localDate(ctx.profile.timezone) });
  if (!parsed.success) return { fieldErrors: { weight: "Enter a realistic weight." } };
  return mutate(async ({ supabase }) => {
    await addHealthMetric(supabase, { metricType: "weight_kg", value: parsed.data.weightKg, unit: "kg", logDate: parsed.data.logDate });
  });
}

export async function logStepsAction(_: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireProfile();
  const parsed = stepsLogSchema.safeParse({ steps: Number(form.get("steps")), logDate: localDate(ctx.profile.timezone) });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  return mutate(async ({ supabase }) => {
    await addHealthMetric(supabase, { metricType: "steps", value: parsed.data.steps, unit: "steps", logDate: parsed.data.logDate });
  });
}

export async function logExerciseAction(_: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireProfile();
  const parsed = exerciseLogSchema.safeParse({
    workoutType: form.get("workoutType") || "Workout",
    durationMinutes: Number(form.get("durationMinutes")),
    intensity: form.get("intensity") || null,
    logDate: localDate(ctx.profile.timezone),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  return mutate(async ({ supabase }) => {
    await addWorkout(supabase, parsed.data);
  });
}

export async function logSleepAction(_: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireProfile();
  const parsed = sleepLogSchema.safeParse({
    wakeDate: localDate(ctx.profile.timezone),
    bedtime: form.get("bedtime"),
    wakeTime: form.get("wakeTime"),
    quality: form.get("quality") ? Number(form.get("quality")) : null,
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  return mutate(async ({ supabase, profile }) => {
    await logSleep(supabase, parsed.data, profile.timezone);
  });
}

export async function logMoodAction(input: { mood: number; energy?: number | null; stress?: number | null }): Promise<ActionState> {
  const ctx = await requireProfile();
  const parsed = moodLogSchema.safeParse({ ...input, logDate: localDate(ctx.profile.timezone) });
  if (!parsed.success) return { error: "Choose a mood from 1 to 5." };
  return mutate(async ({ supabase }) => {
    await upsertMood(supabase, parsed.data);
  });
}

export async function addTaskAction(_: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireProfile();
  const parsed = taskSchema.safeParse({
    title: form.get("title"),
    dueDate: localDate(ctx.profile.timezone),
    priority: form.get("priority") || "medium",
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  return mutate(async ({ supabase }) => {
    await createTask(supabase, parsed.data);
  });
}

export async function toggleTaskAction(id: string, done: boolean): Promise<ActionState> {
  return mutate(async ({ supabase }) => setTaskDone(supabase, id, done));
}

export async function deleteTaskAction(id: string): Promise<ActionState> {
  return mutate(async ({ supabase }) => deleteTask(supabase, id));
}
