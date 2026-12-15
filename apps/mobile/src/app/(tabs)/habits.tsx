import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { Archive, ArchiveRestore, Flame, Pencil, Trash2 } from "lucide-react-native";
import { addDays, currentStreak, localDate, type HabitLogLite } from "@lifeos/business-logic";
import { deleteHabit, listHabitLogs, listHabits, setHabitArchived } from "@lifeos/database";
import { HABIT_CATEGORY_LABELS, WEEKDAY_SHORT_LABELS, type Habit, type HabitCategory } from "@lifeos/types";
import { Banner, Button, Card, Chip, H1, Muted, Screen } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { useTheme } from "@/lib/theme";

function schedule(h: Habit) {
  if (h.frequency === "daily") return "Every day";
  if (h.frequency === "weekdays") return h.weekdays.map((d) => WEEKDAY_SHORT_LABELS[d - 1]).join(", ");
  if (h.frequency === "weekly") return `${h.times_per_week}× per week`;
  return `Every ${h.interval_days} days`;
}

export default function Habits() {
  const { profile } = useAuth();
  const { color } = useTheme();
  const [habits, setHabits] = useState<{ habit: Habit; streak: number }[]>([]);
  const [archivedView, setArchivedView] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const today = localDate(profile?.timezone ?? "UTC");
      const [hs, logs] = await Promise.all([listHabits(supabase, { includeArchived: true }), listHabitLogs(supabase, addDays(today, -90), today)]);
      setHabits(
        hs.map((habit) => {
          const hl: HabitLogLite[] = logs.filter((l) => l.habit_id === habit.id);
          return { habit, streak: habit.is_archived ? 0 : currentStreak(habit, hl, today) };
        }),
      );
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load habits.");
    }
  }, [profile?.timezone]);
  useFocusEffect(useCallback(() => void load(), [load]));

  const list = habits.filter((h) => h.habit.is_archived === archivedView);

  const confirmDelete = (h: Habit) =>
    Alert.alert("Delete habit permanently?", `This removes "${h.name}" and its entire history. Archive it instead to keep the history.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: async () => { await deleteHabit(supabase, h.id).catch((e) => setError(e.message)); void load(); } },
    ]);

  return (
    <Screen>
      <View className="flex-row items-end justify-between pt-2">
        <View>
          <H1>Habits</H1>
          <Muted>Skipped and N/A days never count against you.</Muted>
        </View>
      </View>
      <Button title="New habit" onPress={() => router.push("/habit-form")} />
      <View className="flex-row gap-2">
        <Chip label={`Active (${habits.filter((h) => !h.habit.is_archived).length})`} selected={!archivedView} onPress={() => setArchivedView(false)} />
        <Chip label={`Archived (${habits.filter((h) => h.habit.is_archived).length})`} selected={archivedView} onPress={() => setArchivedView(true)} />
      </View>
      <Banner message={error} />
      {list.length === 0 ? (
        <View className="items-center rounded-xl border border-dashed border-border px-6 py-10">
          <Muted>{archivedView ? "No archived habits." : "No habits yet. Start with one small, specific habit."}</Muted>
        </View>
      ) : (
        list.map(({ habit, streak }) => (
          <Card key={habit.id} className="gap-2">
            <View className="flex-row items-start justify-between">
              <View className="flex-1">
                <Text className="text-[16px] font-semibold text-text">{habit.name}</Text>
                <Muted>{HABIT_CATEGORY_LABELS[habit.category as HabitCategory]} · {schedule(habit)}</Muted>
              </View>
              <View className="flex-row gap-1">
                {!habit.is_archived && (
                  <Pressable accessibilityLabel={`Edit ${habit.name}`} className="p-2" onPress={() => router.push({ pathname: "/habit-form", params: { id: habit.id } })}>
                    <Pencil size={17} color={color("text-muted")} />
                  </Pressable>
                )}
                <Pressable accessibilityLabel={habit.is_archived ? "Restore" : "Archive"} className="p-2" onPress={async () => { await setHabitArchived(supabase, habit.id, !habit.is_archived).catch((e) => setError(e.message)); void load(); }}>
                  {habit.is_archived ? <ArchiveRestore size={17} color={color("text-muted")} /> : <Archive size={17} color={color("text-muted")} />}
                </Pressable>
                <Pressable accessibilityLabel={`Delete ${habit.name}`} className="p-2" onPress={() => confirmDelete(habit)}>
                  <Trash2 size={17} color={color("text-muted")} />
                </Pressable>
              </View>
            </View>
            {streak > 0 ? (
              <View className="flex-row items-center gap-1"><Flame size={13} color={color("activity")} /><Text className="text-[12px] text-activity">{streak} {habit.frequency === "weekly" ? "week" : "day"} streak</Text></View>
            ) : null}
          </Card>
        ))
      )}
    </Screen>
  );
}
