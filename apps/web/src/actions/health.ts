"use server";
import { flOzToMl, isAllowedLogDate, lbToKg, localDate } from "@lifeos/business-logic";
import {
  addHealthMetric,
  addWater,
  deleteHealthMetric,
  deleteMoodLog,
  deleteSleepLog,
  deleteWaterLog,
  logSleep,
  upsertMood,
} from "@lifeos/database";
import { fieldErrors, moodLogSchema, sleepLogSchema, waterLogSchema, weightLogSchema } from "@lifeos/validation";
import { requireProfile } from "@/lib/auth";
import { mutate } from "./mutate";
import type { ActionState } from "./types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_ERROR = "Pick today or a day in the past year.";

/** Reads the entry date from a form, defaulting to today, and rejects future or very old dates. */
async function entryDate(form: FormData): Promise<{ date: string; timezone: string; imperial: boolean } | { error: string }> {
  const { profile } = await requireProfile();
  const today = localDate(profile.timezone);
  const raw = String(form.get("date") ?? "").trim();
  const date = raw || today;
  if (!isAllowedLogDate(date, today)) return { error: DATE_ERROR };
  return { date, timezone: profile.timezone, imperial: profile.unit_system === "imperial" };
}

const optionalInt = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : Number(v));

export async function logWeightEntryAction(_: ActionState, form: FormData): Promise<ActionState> {
  const d = await entryDate(form);
  if ("error" in d) return { fieldErrors: { date: d.error } };
  const raw = Number(form.get("weight"));
  const kg = d.imperial ? lbToKg(raw) : raw;
  const parsed = weightLogSchema.safeParse({ weightKg: Math.round(kg * 10) / 10, logDate: d.date });
  if (!raw || !parsed.success) return { fieldErrors: { weight: "Enter a realistic weight." } };
  return mutate(
    async ({ supabase }) => {
      await addHealthMetric(supabase, { metricType: "weight_kg", value: parsed.data.weightKg, unit: "kg", logDate: parsed.data.logDate });
    },
    { entryDate: d.date },
  );
}

export async function logSleepEntryAction(_: ActionState, form: FormData): Promise<ActionState> {
  const d = await entryDate(form);
  if ("error" in d) return { fieldErrors: { date: d.error } };
  const parsed = sleepLogSchema.safeParse({
    wakeDate: d.date,
    bedtime: form.get("bedtime"),
    wakeTime: form.get("wakeTime"),
    quality: optionalInt(form.get("quality")),
    notes: String(form.get("notes") ?? "").trim() || null,
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  return mutate(
    async ({ supabase }) => {
      await logSleep(supabase, parsed.data, d.timezone);
    },
    { entryDate: d.date },
  );
}

export async function addWaterEntryAction(_: ActionState, form: FormData): Promise<ActionState> {
  const d = await entryDate(form);
  if ("error" in d) return { fieldErrors: { date: d.error } };
  const raw = Number(form.get("amount"));
  const ml = Math.round(d.imperial ? flOzToMl(raw) : raw);
  const parsed = waterLogSchema.safeParse({ amountMl: ml, logDate: d.date });
  if (!raw || !parsed.success) return { fieldErrors: { amount: d.imperial ? "Enter 1 to 169 fl oz." : "Enter 1 to 5000 ml." } };
  return mutate(
    async ({ supabase }) => {
      await addWater(supabase, parsed.data.amountMl, parsed.data.logDate);
    },
    { entryDate: d.date },
  );
}

export async function logMoodEntryAction(_: ActionState, form: FormData): Promise<ActionState> {
  const d = await entryDate(form);
  if ("error" in d) return { fieldErrors: { date: d.error } };
  const parsed = moodLogSchema.safeParse({
    logDate: d.date,
    mood: Number(form.get("mood")),
    energy: optionalInt(form.get("energy")),
    stress: optionalInt(form.get("stress")),
    meditationMinutes: optionalInt(form.get("meditationMinutes")),
    notes: String(form.get("notes") ?? "").trim() || null,
  });
  if (!parsed.success) {
    const errors = fieldErrors(parsed.error);
    if (errors.mood) errors.mood = "Choose how you feel, from 1 to 5.";
    return { fieldErrors: errors };
  }
  return mutate(
    async ({ supabase }) => {
      await upsertMood(supabase, parsed.data);
    },
    { entryDate: d.date },
  );
}

type EntryKind = "sleep" | "water" | "weight" | "mood";

/** Deletes one of the user's own entries. RLS limits deletes to the owner's rows. */
export async function deleteEntryAction(kind: EntryKind, id: string, entryDateValue: string): Promise<ActionState> {
  if (!UUID.test(id)) return { error: "That entry no longer exists." };
  return mutate(
    async ({ supabase }) => {
      if (kind === "sleep") await deleteSleepLog(supabase, id);
      else if (kind === "water") await deleteWaterLog(supabase, id);
      else if (kind === "weight") await deleteHealthMetric(supabase, id);
      else await deleteMoodLog(supabase, id);
    },
    { entryDate: entryDateValue },
  );
}
