import { useCallback, useState } from "react";
import { Switch, Text, View } from "react-native";
import { describeReminder, localDate, planNotifications, REMINDER_TYPE_LABELS } from "@lifeos/business-logic";
import {
  createReminder,
  deleteReminder,
  getNotificationPrefs,
  habitsWithReminders,
  listReminders,
  setReminderEnabled,
  updateNotificationPrefs,
} from "@lifeos/database";
import { WEEKDAY_SHORT_LABELS } from "@lifeos/types";
import { notificationPrefsSchema, REMINDER_KINDS, reminderSchema } from "@lifeos/validation";
import { Banner, Button, Card, Chip, Field, H2, Input, Muted, Screen } from "@/components/ui";
import { RemoveButton, ScreenHeader } from "@/components/screen-header";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { useLoader } from "@/lib/use-loader";
import { NOTIFICATIONS_SUPPORTED, requestNotificationPermission, syncReminders } from "@/lib/notifications";

type Kind = (typeof REMINDER_KINDS)[number];

export default function Reminders() {
  const { profile } = useAuth();
  const tz = profile?.timezone ?? "UTC";
  const { data, msg, setMsg, busy, run } = useLoader(
    useCallback(async () => {
      const [reminders, habits, prefs] = await Promise.all([listReminders(supabase), habitsWithReminders(supabase), getNotificationPrefs(supabase)]);
      return { reminders, habits, prefs };
    }, []),
  );
  const prefs = data?.prefs;
  const [quietFrom, setQuietFrom] = useState<string | null>(null);
  const [quietUntil, setQuietUntil] = useState<string | null>(null);
  const [maxPerDay, setMaxPerDay] = useState<string | null>(null);
  const [kind, setKind] = useState<Kind>("water");
  const [title, setTitle] = useState(REMINDER_TYPE_LABELS.water);
  const [time, setTime] = useState("09:00");
  const [days, setDays] = useState([1, 2, 3, 4, 5, 6, 7]);
  const [repeat, setRepeat] = useState("");
  const [until, setUntil] = useState("");

  const from = quietFrom ?? prefs?.quiet_hours_start?.slice(0, 5) ?? "";
  const to = quietUntil ?? prefs?.quiet_hours_end?.slice(0, 5) ?? "";
  const max = maxPerDay ?? String(prefs?.max_per_day ?? 6);

  async function resync(note: string) {
    const r = await syncReminders(tz);
    const extra = "scheduled" in r ? ` ${r.scheduled} reminder${r.scheduled === 1 ? "" : "s"} scheduled on this phone.` : r.skipped === "no_permission" ? " Allow notifications to get them." : "";
    setMsg({ text: `${note}${extra}`, ok: true });
  }

  async function savePrefs(pushEnabled: boolean) {
    const parsed = notificationPrefsSchema.safeParse({ pushEnabled, quietHoursStart: from || null, quietHoursEnd: to || null, maxPerDay: max });
    if (!parsed.success) return setMsg({ text: parsed.error.issues[0]?.message ?? "Check the settings.", ok: false });
    if (pushEnabled && NOTIFICATIONS_SUPPORTED && !(await requestNotificationPermission())) {
      return setMsg({ text: "Notifications are blocked for LIFEOS. Allow them in Android settings, then try again.", ok: false });
    }
    const ok = await run(() => updateNotificationPrefs(supabase, parsed.data), "Saved.");
    if (ok) await resync("Saved.");
  }

  async function add() {
    const parsed = reminderSchema.safeParse({
      reminderType: kind,
      title,
      timeOfDay: time,
      daysOfWeek: days,
      repeatEveryMinutes: repeat ? Number(repeat) : null,
      endTime: repeat ? until || null : null,
    });
    if (!parsed.success) return setMsg({ text: parsed.error.issues[0]?.message ?? "Check the reminder.", ok: false });
    const ok = await run(() => createReminder(supabase, parsed.data), "Reminder added.");
    if (ok) {
      setRepeat("");
      setUntil("");
      await resync("Reminder added.");
    }
  }

  const upcoming = prefs?.push_enabled
    ? planNotifications({ reminders: data?.reminders ?? [], habits: data?.habits ?? [], prefs, tz, now: new Date(), days: 2, limit: 8 })
    : [];
  const today = localDate(tz);

  return (
    <Screen>
      <ScreenHeader title="Reminders" subtitle="Scheduled on this phone. Quiet hours and a daily limit apply." />
      {!NOTIFICATIONS_SUPPORTED ? <Banner message="Notifications work in the LIFEOS Android app. You can still set reminders here." tone="success" /> : null}
      {msg ? <Banner message={msg.text} tone={msg.ok ? "success" : "danger"} /> : null}

      <Card className="gap-3">
        <View className="flex-row items-center justify-between gap-3">
          <Text className="flex-1 text-[15px] font-medium text-text">Send me reminders</Text>
          <Switch accessibilityLabel="Send me reminders" value={!!prefs?.push_enabled} onValueChange={(v) => savePrefs(v)} disabled={busy || !prefs} />
        </View>
        <View className="flex-row gap-3">
          <View className="flex-1">
            <Field label="Quiet from">
              <Input value={from} onChangeText={setQuietFrom} placeholder="22:00" maxLength={5} />
            </Field>
          </View>
          <View className="flex-1">
            <Field label="Quiet until">
              <Input value={to} onChangeText={setQuietUntil} placeholder="07:00" maxLength={5} />
            </Field>
          </View>
        </View>
        <Field label="At most this many a day">
          <Input value={max} onChangeText={setMaxPerDay} keyboardType="number-pad" maxLength={2} />
        </Field>
        <Button title="Save settings" variant="secondary" onPress={() => savePrefs(!!prefs?.push_enabled)} loading={busy} />
      </Card>

      {prefs?.push_enabled ? (
        <Card className="gap-1">
          <H2>Coming up</H2>
          {upcoming.length === 0 ? <Muted>Nothing scheduled in the next two days.</Muted> : null}
          {upcoming.map((p) => (
            <View key={p.key} className="flex-row justify-between py-1.5">
              <Text className="text-[14px] text-text">{p.title}</Text>
              <Text className="text-[14px] text-text-muted">
                {p.date === today ? "Today" : "Tomorrow"} {p.time}
              </Text>
            </View>
          ))}
        </Card>
      ) : null}

      <Card className="gap-2">
        <H2>Your reminders</H2>
        {data && data.reminders.length === 0 ? <Muted>No reminders yet.</Muted> : null}
        {data?.reminders.map((r) => (
          <View key={r.id} className="flex-row items-center justify-between gap-3 border-b border-border py-2">
            <View className="flex-1">
              <Text className="text-[15px] font-medium text-text">{r.title}</Text>
              <Text className="text-caption text-text-muted">{describeReminder(r)}</Text>
            </View>
            <Switch
              accessibilityLabel={`${r.title} on`}
              value={r.is_enabled}
              onValueChange={async (v) => {
                if (await run(() => setReminderEnabled(supabase, r.id, v), v ? "Turned on." : "Turned off.")) await resync(v ? "Turned on." : "Turned off.");
              }}
            />
            <RemoveButton
              label={`Delete reminder ${r.title}`}
              onConfirm={async () => {
                if (await run(() => deleteReminder(supabase, r.id), "Deleted.")) await resync("Deleted.");
              }}
            />
          </View>
        ))}
        {data?.habits.length ? <Muted className="text-caption">Habit reminders: {data.habits.map((h) => `${h.name} ${h.reminder_time?.slice(0, 5)}`).join(", ")}</Muted> : null}
      </Card>

      <Card className="gap-3">
        <H2>Add a reminder</H2>
        <View className="flex-row flex-wrap gap-2">
          {REMINDER_KINDS.map((k) => (
            <Chip
              key={k}
              label={REMINDER_TYPE_LABELS[k]}
              selected={kind === k}
              onPress={() => {
                setKind(k);
                setTitle(k === "custom" ? "" : REMINDER_TYPE_LABELS[k]);
              }}
            />
          ))}
        </View>
        <Field label="Name">
          <Input value={title} onChangeText={setTitle} maxLength={120} />
        </Field>
        <Field label="Time (HH:MM)">
          <Input value={time} onChangeText={setTime} placeholder="09:00" maxLength={5} />
        </Field>
        <View className="flex-row flex-wrap gap-1.5">
          {WEEKDAY_SHORT_LABELS.map((label, i) => (
            <Chip key={label} label={label} selected={days.includes(i + 1)} onPress={() => setDays(days.includes(i + 1) ? days.filter((d) => d !== i + 1) : [...days, i + 1])} />
          ))}
        </View>
        <View className="flex-row gap-3">
          <View className="flex-1">
            <Field label="Repeat every (min)" hint="Optional">
              <Input value={repeat} onChangeText={setRepeat} keyboardType="number-pad" placeholder="120" maxLength={3} />
            </Field>
          </View>
          <View className="flex-1">
            <Field label="Until (HH:MM)">
              <Input value={until} onChangeText={setUntil} placeholder="20:00" maxLength={5} editable={!!repeat} />
            </Field>
          </View>
        </View>
        <Button title="Add reminder" onPress={add} loading={busy} />
      </Card>
      <Muted className="text-caption">Changes made on the web reach this phone the next time LIFEOS opens.</Muted>
    </Screen>
  );
}
