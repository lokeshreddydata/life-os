import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Switch, Text, View } from "react-native";
import { localDate } from "@lifeos/business-logic";
import { createHabit, DataError, getHabit, updateHabit } from "@lifeos/database";
import { HABIT_CATEGORIES, HABIT_CATEGORY_LABELS, HABIT_FREQUENCIES, HABIT_FREQUENCY_LABELS, WEEKDAY_SHORT_LABELS, type HabitCategory, type HabitFrequency } from "@lifeos/types";
import { fieldErrors, habitSchema } from "@lifeos/validation";
import { Banner, Button, Chip, Field, H1, Input, Screen } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

export default function HabitForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { profile } = useAuth();
  const [name, setName] = useState("");
  const [category, setCategory] = useState<HabitCategory>("health");
  const [frequency, setFrequency] = useState<HabitFrequency>("daily");
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [timesPerWeek, setTimesPerWeek] = useState("3");
  const [intervalDays, setIntervalDays] = useState("2");
  const [reminder, setReminder] = useState(false);
  const [reminderTime, setReminderTime] = useState("08:00");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!id) return;
    getHabit(supabase, id).then((h) => {
      if (!h) return;
      setName(h.name);
      setCategory(h.category as HabitCategory);
      setFrequency(h.frequency as HabitFrequency);
      setWeekdays(h.weekdays.length ? h.weekdays : [1, 2, 3, 4, 5]);
      setTimesPerWeek(String(h.times_per_week ?? 3));
      setIntervalDays(String(h.interval_days ?? 2));
      setReminder(h.reminder_enabled);
      setReminderTime(h.reminder_time?.slice(0, 5) ?? "08:00");
    });
  }, [id]);

  async function save() {
    const parsed = habitSchema.safeParse({
      name, category, frequency, weekdays,
      timesPerWeek: Number(timesPerWeek) || null,
      intervalDays: Number(intervalDays) || null,
      reminderEnabled: reminder,
      reminderTime: reminder ? reminderTime : null,
    });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setSaving(true);
    try {
      if (id) await updateHabit(supabase, id, parsed.data);
      else await createHabit(supabase, parsed.data, localDate(profile?.timezone ?? "UTC"));
      router.back();
    } catch (e) {
      if (e instanceof DataError && e.code === "23505") setErrors({ name: "You already have an active habit with this name." });
      else setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen>
      <H1>{id ? "Edit habit" : "New habit"}</H1>
      <Banner message={error} />
      <Field label="Name" error={errors.name}>
        <Input value={name} onChangeText={setName} placeholder="e.g. Walk 20 minutes" maxLength={120} />
      </Field>
      <Field label="Category">
        <View className="flex-row flex-wrap gap-2">
          {HABIT_CATEGORIES.map((c) => <Chip key={c} label={HABIT_CATEGORY_LABELS[c]} selected={category === c} onPress={() => setCategory(c)} />)}
        </View>
      </Field>
      <Field label="Frequency">
        <View className="flex-row flex-wrap gap-2">
          {HABIT_FREQUENCIES.map((f) => <Chip key={f} label={HABIT_FREQUENCY_LABELS[f]} selected={frequency === f} onPress={() => setFrequency(f)} />)}
        </View>
      </Field>
      {frequency === "weekdays" && (
        <Field label="On these days" error={errors.weekdays}>
          <View className="flex-row justify-between">
            {WEEKDAY_SHORT_LABELS.map((l, i) => {
              const on = weekdays.includes(i + 1);
              return (
                <Pressable key={l} onPress={() => setWeekdays(on ? weekdays.filter((d) => d !== i + 1) : [...weekdays, i + 1])} className={`h-10 w-10 items-center justify-center rounded-lg ${on ? "bg-accent" : "bg-surface-2"}`}>
                  <Text className={`text-[12px] ${on ? "text-accent-fg" : "text-text-muted"}`}>{l}</Text>
                </Pressable>
              );
            })}
          </View>
        </Field>
      )}
      {frequency === "weekly" && (
        <Field label="Times per week" error={errors.timesPerWeek}><Input value={timesPerWeek} onChangeText={setTimesPerWeek} keyboardType="number-pad" /></Field>
      )}
      {frequency === "custom" && (
        <Field label="Repeat every N days" error={errors.intervalDays}><Input value={intervalDays} onChangeText={setIntervalDays} keyboardType="number-pad" /></Field>
      )}
      <View className="flex-row items-center justify-between rounded-xl border border-border p-3">
        <Text className="text-[15px] text-text">Reminder</Text>
        <Switch value={reminder} onValueChange={setReminder} />
      </View>
      {reminder && (
        <Field label="Reminder time (HH:MM)" error={errors.reminderTime} hint="Saved now; push delivery arrives with notifications in Phase 6.">
          <Input value={reminderTime} onChangeText={setReminderTime} maxLength={5} />
        </Field>
      )}
      <Button title={id ? "Save changes" : "Create habit"} onPress={save} loading={saving} />
      <Button title="Cancel" variant="ghost" onPress={() => router.back()} />
    </Screen>
  );
}
