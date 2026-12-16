import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import { localDate, planNotifications } from "@lifeos/business-logic";
import { getNotificationPrefs, habitsWithReminders, listReminders } from "@lifeos/database";
import { supabase } from "./supabase";

/**
 * Reminders are local notifications scheduled on this phone from the user's
 * reminders, habit reminder times and quiet hours. No push server is
 * involved, so nothing about the user leaves the device to deliver them.
 * The next 7 days are scheduled (at most 60) and rebuilt each time the app
 * opens or a reminder changes.
 */

export const NOTIFICATIONS_SUPPORTED = Platform.OS !== "web";
const CHANNEL = "reminders";

if (NOTIFICATIONS_SUPPORTED) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

export async function notificationPermission(): Promise<"granted" | "denied" | "undetermined" | "unsupported"> {
  if (!NOTIFICATIONS_SUPPORTED) return "unsupported";
  const p = await Notifications.getPermissionsAsync();
  return p.granted ? "granted" : p.canAskAgain ? "undetermined" : "denied";
}

/** Asks Android/iOS for permission. Returns whether notifications may be shown. */
export async function requestNotificationPermission(): Promise<boolean> {
  if (!NOTIFICATIONS_SUPPORTED) return false;
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: "Reminders", importance: Notifications.AndroidImportance.DEFAULT });
  }
  const p = await Notifications.requestPermissionsAsync();
  return p.granted;
}

export type SyncResult = { scheduled: number } | { skipped: "unsupported" | "off" | "no_permission" };

/** Replaces this phone's scheduled reminders with the current plan. */
export async function syncReminders(timezone: string): Promise<SyncResult> {
  if (!NOTIFICATIONS_SUPPORTED) return { skipped: "unsupported" };
  const prefs = await getNotificationPrefs(supabase);
  if (!prefs?.push_enabled) {
    await Notifications.cancelAllScheduledNotificationsAsync();
    return { skipped: "off" };
  }
  if ((await notificationPermission()) !== "granted") return { skipped: "no_permission" };
  const today = localDate(timezone);
  const [reminders, habits, logs] = await Promise.all([
    listReminders(supabase),
    habitsWithReminders(supabase),
    supabase.from("habit_logs").select("habit_id").eq("log_date", today),
  ]);
  const plan = planNotifications({
    reminders,
    habits,
    prefs,
    tz: timezone,
    now: new Date(),
    days: 7,
    limit: 60,
    loggedToday: new Set((logs.data ?? []).map((l) => l.habit_id)),
  });
  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const p of plan) {
    await Notifications.scheduleNotificationAsync({
      identifier: p.key,
      content: { title: p.title, body: p.body, data: { source: p.source, id: p.sourceId } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: p.at, channelId: CHANNEL },
    });
  }
  return { scheduled: plan.length };
}
