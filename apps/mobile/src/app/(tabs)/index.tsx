import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, Text, View } from "react-native";
import { Check, Flame } from "lucide-react-native";
import { formatDuration, formatLongDate, formatShortWeekday, formatVolume, formatWeight, flOzToMl } from "@lifeos/business-logic";
import { addWater, clearHabitLog, setHabitLog, upsertMood } from "@lifeos/database";
import type { HabitLogStatus } from "@lifeos/types";
import { ProgressRing } from "@/components/progress-ring";
import { Banner, Button, Card, H2, Muted, Screen } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { useDashboard } from "@/lib/use-dashboard";
import { useTheme } from "@/lib/theme";

const MOODS = ["😞", "😕", "😐", "🙂", "😄"];

function Tile({ label, value, sub, progress, colorToken }: { label: string; value: string | null; sub?: string; progress?: number | null; colorToken: Parameters<ReturnType<typeof useTheme>["color"]>[0] }) {
  const { color } = useTheme();
  return (
    <View className="w-[48%] rounded-2xl border border-border bg-surface p-3.5">
      <Text className="text-[12px] font-medium text-text-muted">{label}</Text>
      <Text className={`mt-2 text-[22px] font-semibold ${value === null ? "text-text-subtle" : "text-text"}`}>{value ?? "—"}</Text>
      <Text className="text-caption text-text-subtle">{sub ?? (value === null ? "No data yet" : " ")}</Text>
      {progress !== undefined ? (
        <View className="mt-2 h-1 overflow-hidden rounded-full bg-surface-2">
          <View style={{ width: `${Math.min(100, progress ?? 0)}%`, backgroundColor: color(colorToken) }} className="h-full rounded-full" />
        </View>
      ) : null}
    </View>
  );
}

export default function Home() {
  const { data: d, error, loading, reload } = useDashboard();
  const { color } = useTheme();
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  async function act(fn: () => Promise<unknown>) {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
      await reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  if (loading && !d) return <View className="flex-1 items-center justify-center bg-bg"><ActivityIndicator /></View>;
  if (!d) return <Screen><Banner message={error ?? "Could not load your dashboard."} /><Button title="Try again" onPress={reload} /></Screen>;

  const units = d.profile.unit_system as "metric" | "imperial";
  const pct = (v: number | null, t: number | null) => (v !== null && t ? (v / t) * 100 : null);
  const setStatus = (id: string, current: HabitLogStatus | null, s: HabitLogStatus) =>
    act(() => (current === s ? clearHabitLog(supabase, id, d.today) : setHabitLog(supabase, { habitId: id, logDate: d.today, status: s })));

  return (
    <Screen onRefresh={<RefreshControl refreshing={loading} onRefresh={reload} />}>
      <View className="pt-2">
        <Muted className="uppercase tracking-[1.5px]">{formatLongDate(d.today)}</Muted>
        <Text className="mt-1 text-[28px] font-semibold tracking-tight text-accent">{d.briefing.headline}</Text>
        <Muted>{d.briefing.subline}</Muted>
      </View>
      <Banner message={error ?? actionError} />

      {d.briefing.priorities.length ? (
        <Card className="gap-2">
          <H2>Today's priorities</H2>
          {d.briefing.priorities.map((p) => (
            <View key={p} className="flex-row gap-2.5">
              <View className="mt-[7px] h-1.5 w-1.5 rounded-full bg-accent" />
              <Text className="flex-1 text-[14px] text-text">{p}</Text>
            </View>
          ))}
        </Card>
      ) : null}

      <Card className="flex-row items-center gap-4">
        <ProgressRing value={d.score.score} size={112} stroke={10}>
          {d.score.score === null ? (
            <Text className="px-3 text-center text-caption text-text-muted">Not enough data yet</Text>
          ) : (
            <>
              <Text className="text-[30px] font-semibold text-text">{d.score.score}</Text>
              <Text className="text-caption text-text-subtle">of 100</Text>
            </>
          )}
        </ProgressRing>
        <View className="flex-1 gap-1.5">
          <H2>LIFEOS score</H2>
          {d.score.categories.map((c) => (
            <View key={c.key} className="flex-row justify-between">
              <Text className={`text-[12px] ${c.eligible ? "text-text" : "text-text-subtle"}`}>{c.label}</Text>
              <Text className="text-[12px] text-text-muted">{c.eligible ? `${c.points}/${c.weight}` : "—"}</Text>
            </View>
          ))}
        </View>
      </Card>
      <Muted className="-mt-2 px-1 text-caption">Only categories with data and a target are scored. Missing data is never counted as zero.</Muted>

      <View className="flex-row flex-wrap justify-between gap-y-3">
        <Tile label="Habits" colorToken="habits" value={d.habits.completionRate === null ? null : `${d.habits.completionRate}%`} sub={`${d.habits.pending} pending`} progress={d.habits.completionRate} />
        <Tile label="Weight" colorToken="activity" value={d.weight.latestKg === null ? null : formatWeight(d.weight.latestKg, units)} sub={d.weight.measuredOn ?? undefined} />
        <Tile label="BMI (screening)" colorToken="personal" value={d.bmi.value?.toFixed(1) ?? null} sub={d.bmi.label ?? (d.profile.height_cm ? "Log weight" : "Add height")} />
        <Tile label="Water" colorToken="water" value={d.waterLogged ? formatVolume(d.waterMl, units) : null} sub={d.profile.water_target_ml ? `of ${formatVolume(d.profile.water_target_ml, units)}` : undefined} progress={pct(d.waterLogged ? d.waterMl : null, d.profile.water_target_ml)} />
        <Tile label="Sleep" colorToken="sleep" value={d.sleep.minutes === null ? null : formatDuration(d.sleep.minutes)} progress={pct(d.sleep.minutes, d.profile.sleep_target_minutes)} />
        <Tile label="Steps" colorToken="nutrition" value={d.steps?.toLocaleString() ?? null} progress={pct(d.steps, d.profile.step_target)} />
        <Tile label="Exercise" colorToken="activity" value={d.exerciseMinutes === null ? null : `${d.exerciseMinutes} min`} progress={pct(d.exerciseMinutes, d.profile.exercise_target_minutes)} />
        <Tile label="Mood" colorToken="mental" value={d.mood ? `${d.mood.mood}/5` : null} />
      </View>

      <Card className="gap-3">
        <View className="flex-row items-center justify-between">
          <H2>Today's habits</H2>
          <Pressable onPress={() => router.push("/habits")}><Text className="text-[13px] text-text-muted">Manage</Text></Pressable>
        </View>
        {d.habits.due.length === 0 ? (
          <View className="items-center gap-3 rounded-xl border border-dashed border-border py-6">
            <Muted>No habits due today.</Muted>
            <Button small title="Create a habit" onPress={() => router.push("/habit-form")} />
          </View>
        ) : (
          d.habits.due.map(({ habit, status, streak }) => (
            <View key={habit.id} className="gap-2 border-b border-border pb-3 last:border-b-0">
              <View className="flex-row items-center gap-3">
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: status === "completed" }}
                  accessibilityLabel={habit.name}
                  disabled={busy}
                  onPress={() => setStatus(habit.id, status, "completed")}
                  className={`h-7 w-7 items-center justify-center rounded-full border-2 ${status === "completed" ? "border-accent bg-accent" : "border-border"}`}
                >
                  {status === "completed" ? <Check size={15} color={color("accent-fg")} strokeWidth={3} /> : null}
                </Pressable>
                <View className="flex-1">
                  <Text className={`text-[15px] font-medium ${status === "skipped" || status === "not_applicable" ? "text-text-subtle line-through" : "text-text"}`}>{habit.name}</Text>
                  {streak > 0 ? (
                    <View className="flex-row items-center gap-1"><Flame size={12} color={color("activity")} /><Text className="text-caption text-activity">{streak} {habit.frequency === "weekly" ? "week" : "day"} streak</Text></View>
                  ) : null}
                </View>
              </View>
              <View className="flex-row gap-1.5 pl-10">
                {(["partial", "skipped", "not_applicable"] as const).map((s) => (
                  <Pressable key={s} disabled={busy} onPress={() => setStatus(habit.id, status, s)} className={`rounded-md px-2.5 py-1 ${status === s ? "bg-surface-2" : ""}`}>
                    <Text className={`text-[12px] ${status === s ? "text-text" : "text-text-subtle"}`}>{s === "partial" ? "Partly" : s === "skipped" ? "Skip" : "N/A"}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ))
        )}
      </Card>

      <Card className="gap-3">
        <H2>Water</H2>
        <View className="flex-row gap-2">
          {(units === "metric" ? [250, 500, 750] : [8, 16, 24]).map((a) => (
            <Button key={a} className="flex-1" variant="secondary" small disabled={busy} title={`+${a} ${units === "metric" ? "ml" : "oz"}`} onPress={() => act(() => addWater(supabase, Math.round(units === "metric" ? a : flOzToMl(a)), d.today))} />
          ))}
        </View>
      </Card>

      <Card className="gap-3">
        <H2>{d.mood ? "Mood check-in (update)" : "How are you feeling?"}</H2>
        <View className="flex-row justify-between">
          {MOODS.map((e, i) => (
            <Pressable key={e} accessibilityLabel={`Mood ${i + 1} of 5`} disabled={busy} onPress={() => act(() => upsertMood(supabase, { logDate: d.today, mood: i + 1 }))} className={`h-12 w-12 items-center justify-center rounded-xl ${d.mood?.mood === i + 1 ? "bg-mental/15" : "bg-surface-2"}`}>
              <Text className="text-2xl">{e}</Text>
            </Pressable>
          ))}
        </View>
      </Card>

      <Card className="gap-3">
        <H2>Weekly performance</H2>
        <View className="h-32 flex-row items-end justify-between">
          {d.week.map((p) => (
            <View key={p.date} className="flex-1 items-center gap-1">
              <Text className="text-[10px] text-text-subtle">{p.score ?? ""}</Text>
              <View className="w-5 rounded-md bg-habits" style={{ height: Math.max(2, (p.habitRate ?? 0) * 0.8), opacity: p.habitRate === null ? 0.2 : 0.9 }} />
              <Text className="text-[11px] text-text-muted">{formatShortWeekday(p.date)}</Text>
            </View>
          ))}
        </View>
        <Muted className="text-caption">Bars: habit completion %. Numbers: daily LIFEOS score.</Muted>
      </Card>
    </Screen>
  );
}
