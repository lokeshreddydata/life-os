import type { Database } from "@lifeos/types";
import type { NotificationPrefsInput, ReminderInput } from "@lifeos/validation";
import type { HcImport } from "@lifeos/business-logic";
import { check, checkMaybe, requireUserId, type LifeosClient } from "./client";

export type Reminder = Database["public"]["Tables"]["reminders"]["Row"];
export type NotificationPrefs = Database["public"]["Tables"]["notification_preferences"]["Row"];
export type Integration = Database["public"]["Tables"]["user_integrations"]["Row"];

const reminderRow = (r: ReminderInput) => ({
  reminder_type: r.reminderType,
  title: r.title,
  time_of_day: r.timeOfDay,
  days_of_week: [...new Set(r.daysOfWeek)].sort(),
  repeat_every_minutes: r.repeatEveryMinutes ?? null,
  end_time: r.repeatEveryMinutes ? (r.endTime ?? null) : null,
  is_enabled: r.isEnabled,
});

export async function listReminders(client: LifeosClient): Promise<Reminder[]> {
  return check(await client.from("reminders").select("*").neq("reminder_type", "habit").order("time_of_day"));
}

export async function createReminder(client: LifeosClient, input: ReminderInput): Promise<Reminder> {
  const userId = await requireUserId(client);
  return check(await client.from("reminders").insert({ user_id: userId, ...reminderRow(input) }).select().single());
}

export async function updateReminder(client: LifeosClient, id: string, input: ReminderInput): Promise<void> {
  check(await client.from("reminders").update(reminderRow(input)).eq("id", id));
}

export async function setReminderEnabled(client: LifeosClient, id: string, enabled: boolean): Promise<void> {
  check(await client.from("reminders").update({ is_enabled: enabled }).eq("id", id));
}

export async function deleteReminder(client: LifeosClient, id: string): Promise<void> {
  check(await client.from("reminders").delete().eq("id", id));
}

export async function getNotificationPrefs(client: LifeosClient): Promise<NotificationPrefs | null> {
  const userId = await requireUserId(client);
  return checkMaybe(await client.from("notification_preferences").select("*").eq("user_id", userId).maybeSingle());
}

export async function updateNotificationPrefs(client: LifeosClient, input: NotificationPrefsInput): Promise<void> {
  const userId = await requireUserId(client);
  check(
    await client
      .from("notification_preferences")
      .update({
        push_enabled: input.pushEnabled,
        quiet_hours_start: input.quietHoursStart || null,
        quiet_hours_end: input.quietHoursEnd || null,
        max_per_day: input.maxPerDay,
      })
      .eq("user_id", userId),
  );
}

/** Habits with a reminder time, for planning habit notifications. */
export async function habitsWithReminders(client: LifeosClient) {
  return check(
    await client
      .from("habits")
      .select("id, name, reminder_enabled, reminder_time, frequency, weekdays, times_per_week, interval_days, start_date, is_archived")
      .eq("reminder_enabled", true)
      .eq("is_archived", false),
  );
}

// ---------------------------------------------------------------------------
// Android Health Connect
// ---------------------------------------------------------------------------

export async function getHealthConnect(client: LifeosClient): Promise<Integration | null> {
  return checkMaybe(await client.from("user_integrations").select("*").eq("provider", "health_connect").maybeSingle());
}

/** Records the user's consent after Android granted the permissions. */
export async function connectHealthConnect(client: LifeosClient, scopes: string[]): Promise<void> {
  const userId = await requireUserId(client);
  check(
    await client.from("user_integrations").upsert(
      { user_id: userId, provider: "health_connect", status: "connected", scopes, consent_granted_at: new Date().toISOString(), last_error: null },
      { onConflict: "user_id,provider" },
    ),
  );
}

/** Stops future imports. Already imported data stays unless the user deletes it. */
export async function disconnectHealthConnect(client: LifeosClient): Promise<void> {
  check(await client.from("user_integrations").update({ status: "disconnected", scopes: [] }).eq("provider", "health_connect"));
}

export async function recordHealthConnectError(client: LifeosClient, message: string): Promise<void> {
  check(await client.from("user_integrations").update({ last_error: message.slice(0, 1000) }).eq("provider", "health_connect"));
}

export async function importHealthConnect(client: LifeosClient, rows: HcImport): Promise<{ metrics: number; sleep: number; workouts: number }> {
  const { data, error } = await client.rpc("import_health_connect", { p_metrics: rows.metrics, p_sleep: rows.sleep, p_workouts: rows.workouts });
  if (error) check({ data: null, error });
  return data as { metrics: number; sleep: number; workouts: number };
}

/** Deletes everything that was imported from Health Connect. Manual entries are untouched. */
export async function deleteHealthConnectData(client: LifeosClient): Promise<void> {
  check(await client.from("health_metrics").delete().eq("source", "health_connect"));
  check(await client.from("sleep_logs").delete().eq("source", "health_connect"));
  check(await client.from("workout_logs").delete().eq("source", "health_connect"));
}
