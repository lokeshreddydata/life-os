import { useCallback, useState } from "react";
import { Text, View } from "react-native";
import { daysLeft, localDate } from "@lifeos/business-logic";
import { createGoal, deleteGoal, listGoals, updateGoal } from "@lifeos/database";
import { goalSchema } from "@lifeos/validation";
import { Banner, Button, Card, Chip, Field, H2, Input, Muted, Screen } from "@/components/ui";
import { RemoveButton, ScreenHeader } from "@/components/screen-header";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { useLoader } from "@/lib/use-loader";

const TIMEFRAMES = [
  { v: "weekly", l: "Weekly" },
  { v: "monthly", l: "Monthly" },
  { v: "long_term", l: "Long term" },
] as const;

export default function Goals() {
  const { profile } = useAuth();
  const today = localDate(profile?.timezone ?? "UTC");
  const { data, msg, setMsg, busy, run } = useLoader(useCallback(() => listGoals(supabase), []));
  const [title, setTitle] = useState("");
  const [timeframe, setTimeframe] = useState<(typeof TIMEFRAMES)[number]["v"]>("monthly");
  const [habitIds, setHabitIds] = useState<string[]>([]);

  return (
    <Screen>
      <ScreenHeader title="Goals" subtitle="What you're working towards, and the habits that get you there." />
      {msg ? <Banner message={msg.text} tone={msg.ok ? "success" : "danger"} /> : null}
      {data?.goals.filter((g) => g.goal.status === "active").map(({ goal, habits, suggestedProgress }) => {
        const left = daysLeft(goal.target_date, today);
        return (
          <Card key={goal.id} className="gap-3">
            <View className="flex-row items-center justify-between">
              <View className="flex-1"><H2>{goal.title}</H2></View>
              <RemoveButton label={goal.title} onConfirm={() => void run(() => deleteGoal(supabase, goal.id), "Goal deleted.")} />
            </View>
            {left !== null ? <Muted>{left >= 0 ? `${left} days left` : `${-left} days past the target date`}</Muted> : null}
            <View className="h-2 overflow-hidden rounded-full bg-surface-2">
              <View className="h-2 rounded-full bg-accent" style={{ width: `${goal.progress_pct}%` }} />
            </View>
            <View className="flex-row items-center gap-2">
              <Text className="flex-1 text-[13px] text-text-muted">{goal.progress_pct}% done</Text>
              <Button small variant="secondary" title="−10" onPress={() => void run(() => updateGoal(supabase, goal.id, { progressPct: goal.progress_pct - 10 }), "Progress updated.")} />
              <Button small variant="secondary" title="+10" onPress={() => void run(() => updateGoal(supabase, goal.id, { progressPct: goal.progress_pct + 10 }), "Progress updated.")} />
            </View>
            {suggestedProgress !== null && suggestedProgress !== goal.progress_pct ? (
              <Button small variant="ghost" title={`Use ${suggestedProgress}% from linked habits`} onPress={() => void run(() => updateGoal(supabase, goal.id, { progressPct: suggestedProgress }), "Progress updated.")} />
            ) : null}
            {habits.map(({ habit, rate30 }) => (
              <Text key={habit.id} className="text-[13px] text-text-muted">• {habit.name}: {rate30 === null ? "no data yet" : `${rate30}% last 30 days`}</Text>
            ))}
            <Button small title="Mark complete" onPress={() => void run(() => updateGoal(supabase, goal.id, { status: "completed" }), "Goal completed. Well done.")} />
          </Card>
        );
      })}
      <Card className="gap-3">
        <H2>New goal</H2>
        <Field label="Goal"><Input value={title} onChangeText={setTitle} placeholder="Run a 5K" /></Field>
        <View className="flex-row flex-wrap gap-2">
          {TIMEFRAMES.map((t) => <Chip key={t.v} label={t.l} selected={timeframe === t.v} onPress={() => setTimeframe(t.v)} />)}
        </View>
        {data?.unlinkedHabits.length ? (
          <>
            <Muted>Link habits</Muted>
            <View className="flex-row flex-wrap gap-2">
              {data.unlinkedHabits.map((h) => (
                <Chip key={h.id} label={h.name} selected={habitIds.includes(h.id)} onPress={() => setHabitIds(habitIds.includes(h.id) ? habitIds.filter((x) => x !== h.id) : [...habitIds, h.id])} />
              ))}
            </View>
          </>
        ) : null}
        <Button title="Create goal" loading={busy} onPress={async () => {
          const p = goalSchema.safeParse({ title, timeframe, priority: "medium", startDate: today, habitIds });
          if (!p.success) return setMsg({ text: p.error.issues[0]?.message ?? "Check the goal.", ok: false });
          if (await run(() => createGoal(supabase, p.data), "Goal created.")) {
            setTitle("");
            setHabitIds([]);
          }
        }} />
      </Card>
      {data?.goals.some((g) => g.goal.status !== "active") ? (
        <Card>
          <H2>Other goals</H2>
          {data.goals.filter((g) => g.goal.status !== "active").map(({ goal }) => (
            <Text key={goal.id} className="py-1 text-[13px] text-text-muted">{goal.title} · {goal.status === "completed" ? "Completed" : goal.status}</Text>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}
