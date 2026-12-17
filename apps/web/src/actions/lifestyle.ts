"use server";
import { isAllowedLogDate, localDate } from "@lifeos/business-logic";
import {
  addMeal,
  createDisciplineTracker,
  createGoal,
  createJournalEntry,
  deleteDisciplineLog,
  deleteDisciplineTracker,
  deleteGoal,
  deleteJournalEntry,
  deleteMeal,
  linkHabitToGoal,
  logDiscipline,
  setDisciplineTrackerActive,
  updateGoal,
  updateJournalEntry,
} from "@lifeos/database";
import { disciplineLogSchema, disciplineTrackerSchema, fieldErrors, goalSchema, journalSchema, mealSchema } from "@lifeos/validation";
import { requireProfile } from "@/lib/auth";
import { mutate } from "./mutate";
import type { ActionState } from "./types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_ERROR = "Pick today or a day in the past year.";
const str = (v: FormDataEntryValue | null) => (v === null ? "" : String(v).trim());
const optNum = (v: FormDataEntryValue | null) => (str(v) === "" ? null : Number(v));

async function today() {
  const { profile } = await requireProfile();
  return localDate(profile.timezone);
}

/* ------------------------------------------------------------ nutrition */

export async function addMealAction(_: ActionState, form: FormData): Promise<ActionState> {
  const t = await today();
  const date = str(form.get("date")) || t;
  if (!isAllowedLogDate(date, t)) return { fieldErrors: { date: DATE_ERROR } };
  const parsed = mealSchema.safeParse({
    mealType: form.get("mealType"),
    description: str(form.get("description")),
    calories: optNum(form.get("calories")),
    proteinG: optNum(form.get("protein")),
    carbsG: optNum(form.get("carbs")),
    fatG: optNum(form.get("fat")),
    isEstimated: form.get("exact") !== "on",
    logDate: date,
  });
  if (!parsed.success) {
    const e = fieldErrors(parsed.error);
    return { fieldErrors: { ...e, protein: e.proteinG ?? "", carbs: e.carbsG ?? "", fat: e.fatG ?? "" } };
  }
  return mutate(async ({ supabase }) => void (await addMeal(supabase, parsed.data)), { entryDate: date });
}

export async function deleteMealAction(id: string): Promise<ActionState> {
  if (!UUID.test(id)) return { error: "That meal no longer exists." };
  return mutate(async ({ supabase }) => deleteMeal(supabase, id));
}

/* ------------------------------------------------------------ discipline */

export async function createTrackerAction(_: ActionState, form: FormData): Promise<ActionState> {
  const t = await today();
  const startedOn = str(form.get("startedOn")) || t;
  if (!isAllowedLogDate(startedOn, t)) return { fieldErrors: { startedOn: DATE_ERROR } };
  const parsed = disciplineTrackerSchema.safeParse({
    name: str(form.get("name")),
    category: form.get("category"),
    unit: str(form.get("unit")) || "times",
    goalMode: form.get("goalMode"),
    dailyLimit: optNum(form.get("dailyLimit")),
    startedOn,
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  return mutate(async ({ supabase }) => void (await createDisciplineTracker(supabase, parsed.data)));
}

export async function logDisciplineAction(_: ActionState, form: FormData): Promise<ActionState> {
  const t = await today();
  const date = str(form.get("date")) || t;
  if (!isAllowedLogDate(date, t)) return { fieldErrors: { date: DATE_ERROR } };
  const parsed = disciplineLogSchema.safeParse({
    trackerId: form.get("trackerId"),
    logDate: date,
    quantity: optNum(form.get("quantity")) ?? 0,
    isRelapse: form.get("isRelapse") === "on",
    contextNote: str(form.get("note")) || null,
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  return mutate(async ({ supabase }) => void (await logDiscipline(supabase, parsed.data)));
}

export async function setTrackerActiveAction(id: string, active: boolean): Promise<ActionState> {
  if (!UUID.test(id)) return { error: "That tracker no longer exists." };
  return mutate(async ({ supabase }) => setDisciplineTrackerActive(supabase, id, active));
}

export async function deleteTrackerAction(id: string): Promise<ActionState> {
  if (!UUID.test(id)) return { error: "That tracker no longer exists." };
  return mutate(async ({ supabase }) => deleteDisciplineTracker(supabase, id));
}

export async function deleteDisciplineLogAction(id: string): Promise<ActionState> {
  if (!UUID.test(id)) return { error: "That entry no longer exists." };
  return mutate(async ({ supabase }) => deleteDisciplineLog(supabase, id));
}

/* ------------------------------------------------------------ goals */

export async function createGoalAction(_: ActionState, form: FormData): Promise<ActionState> {
  const t = await today();
  const parsed = goalSchema.safeParse({
    title: str(form.get("title")),
    description: str(form.get("description")) || null,
    timeframe: form.get("timeframe"),
    priority: form.get("priority") || "medium",
    startDate: t,
    targetDate: str(form.get("targetDate")) || null,
    habitIds: form.getAll("habitIds").map(String).filter((id) => UUID.test(id)),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  return mutate(async ({ supabase }) => void (await createGoal(supabase, parsed.data)));
}

export async function updateGoalAction(
  id: string,
  patch: { status?: "active" | "completed" | "paused" | "abandoned"; progressPct?: number },
): Promise<ActionState> {
  if (!UUID.test(id)) return { error: "That goal no longer exists." };
  if (patch.progressPct !== undefined && !(patch.progressPct >= 0 && patch.progressPct <= 100)) return { error: "Progress is 0 to 100%." };
  if (patch.status && !["active", "completed", "paused", "abandoned"].includes(patch.status)) return { error: "Unknown status." };
  return mutate(async ({ supabase }) => updateGoal(supabase, id, patch));
}

export async function linkHabitAction(habitId: string, goalId: string | null): Promise<ActionState> {
  if (!UUID.test(habitId) || (goalId !== null && !UUID.test(goalId))) return { error: "That item no longer exists." };
  return mutate(async ({ supabase }) => linkHabitToGoal(supabase, habitId, goalId));
}

export async function deleteGoalAction(id: string): Promise<ActionState> {
  if (!UUID.test(id)) return { error: "That goal no longer exists." };
  return mutate(async ({ supabase }) => deleteGoal(supabase, id));
}

/* ------------------------------------------------------------ journal */

export async function saveJournalAction(_: ActionState, form: FormData): Promise<ActionState> {
  const t = await today();
  const date = str(form.get("date")) || t;
  if (!isAllowedLogDate(date, t)) return { fieldErrors: { date: DATE_ERROR } };
  const kind = form.get("kind") === "gratitude" ? "gratitude" : "journal";
  // Gratitude entries are up to three short lines, stored one per line.
  const body =
    kind === "gratitude"
      ? [form.get("g1"), form.get("g2"), form.get("g3")].map(str).filter(Boolean).join("\n")
      : str(form.get("body"));
  const parsed = journalSchema.safeParse({
    kind,
    entryDate: date,
    title: str(form.get("title")) || null,
    body,
    mood: optNum(form.get("mood")),
  });
  if (!parsed.success) {
    const e = fieldErrors(parsed.error);
    if (kind === "gratitude" && e.body) e.g1 = "Write at least one thing.";
    return { fieldErrors: e };
  }
  const id = str(form.get("id"));
  if (id && !UUID.test(id)) return { error: "That entry no longer exists." };
  return mutate(async ({ supabase }) => {
    if (id) await updateJournalEntry(supabase, id, parsed.data);
    else await createJournalEntry(supabase, parsed.data);
  });
}

export async function deleteJournalAction(id: string): Promise<ActionState> {
  if (!UUID.test(id)) return { error: "That entry no longer exists." };
  return mutate(async ({ supabase }) => deleteJournalEntry(supabase, id));
}
