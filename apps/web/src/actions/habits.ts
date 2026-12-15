"use server";
import { revalidatePath } from "next/cache";
import { localDate } from "@lifeos/business-logic";
import { createHabit, DataError, deleteHabit, setHabitArchived, updateHabit } from "@lifeos/database";
import { fieldErrors, habitSchema } from "@lifeos/validation";
import { requireProfile } from "@/lib/auth";
import type { ActionState } from "./types";

export async function saveHabitAction(id: string | null, input: unknown): Promise<ActionState> {
  const parsed = habitSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const { supabase, profile } = await requireProfile();
  try {
    if (id) await updateHabit(supabase, id, parsed.data);
    else await createHabit(supabase, parsed.data, localDate(profile.timezone));
  } catch (e) {
    if (e instanceof DataError && e.code === "23505") return { fieldErrors: { name: "You already have an active habit with this name." } };
    return { error: e instanceof DataError ? e.message : "Could not save the habit." };
  }
  revalidatePath("/habits");
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function archiveHabitAction(id: string, archived: boolean): Promise<ActionState> {
  const { supabase } = await requireProfile();
  try {
    await setHabitArchived(supabase, id, archived);
  } catch (e) {
    if (e instanceof DataError && e.code === "23505") return { error: "An active habit already uses this name. Rename it first." };
    return { error: e instanceof DataError ? e.message : "Could not update the habit." };
  }
  revalidatePath("/habits");
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function deleteHabitAction(id: string): Promise<ActionState> {
  const { supabase } = await requireProfile();
  try {
    await deleteHabit(supabase, id);
  } catch (e) {
    return { error: e instanceof DataError ? e.message : "Could not delete the habit." };
  }
  revalidatePath("/habits");
  revalidatePath("/dashboard");
  return { ok: true };
}
