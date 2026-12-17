"use server";
import { revalidatePath } from "next/cache";
import {
  createReminder,
  DataError,
  deleteHealthConnectData,
  deleteReminder,
  disconnectHealthConnect,
  setReminderEnabled,
  updateNotificationPrefs,
} from "@lifeos/database";
import { fieldErrors, notificationPrefsSchema, reminderSchema } from "@lifeos/validation";
import { requireProfile } from "@/lib/auth";
import type { ActionState } from "./types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail = (e: unknown, fallback: string): ActionState => ({ error: e instanceof DataError ? e.message : fallback });

export async function savePrefsAction(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = notificationPrefsSchema.safeParse({
    pushEnabled: form.get("pushEnabled") === "on",
    quietHoursStart: (form.get("quietHoursStart") as string) || null,
    quietHoursEnd: (form.get("quietHoursEnd") as string) || null,
    maxPerDay: form.get("maxPerDay"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const { supabase } = await requireProfile();
  try {
    await updateNotificationPrefs(supabase, parsed.data);
  } catch (e) {
    return fail(e, "Could not save.");
  }
  revalidatePath("/reminders");
  return { ok: true, message: "Saved. Your phone picks this up next time LIFEOS opens." };
}

export async function addReminderAction(input: unknown): Promise<ActionState> {
  const parsed = reminderSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const { supabase } = await requireProfile();
  try {
    await createReminder(supabase, parsed.data);
  } catch (e) {
    return fail(e, "Could not add the reminder.");
  }
  revalidatePath("/reminders");
  return { ok: true };
}

export async function toggleReminderAction(id: string, enabled: boolean): Promise<ActionState> {
  if (!UUID.test(id)) return { error: "That reminder no longer exists." };
  const { supabase } = await requireProfile();
  try {
    await setReminderEnabled(supabase, id, enabled);
  } catch (e) {
    return fail(e, "Could not update the reminder.");
  }
  revalidatePath("/reminders");
  return { ok: true };
}

export async function deleteReminderAction(id: string): Promise<ActionState> {
  if (!UUID.test(id)) return { error: "That reminder no longer exists." };
  const { supabase } = await requireProfile();
  try {
    await deleteReminder(supabase, id);
  } catch (e) {
    return fail(e, "Could not delete the reminder.");
  }
  revalidatePath("/reminders");
  return { ok: true };
}

export async function disconnectHealthConnectAction(): Promise<ActionState> {
  const { supabase } = await requireProfile();
  try {
    await disconnectHealthConnect(supabase);
  } catch (e) {
    return fail(e, "Could not disconnect.");
  }
  revalidatePath("/reminders");
  return { ok: true };
}

export async function deleteHealthConnectDataAction(): Promise<ActionState> {
  const { supabase } = await requireProfile();
  try {
    await deleteHealthConnectData(supabase);
  } catch (e) {
    return fail(e, "Could not delete the imported data.");
  }
  revalidatePath("/reminders");
  revalidatePath("/health", "layout");
  revalidatePath("/dashboard");
  return { ok: true };
}
