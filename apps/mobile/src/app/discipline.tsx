import { useCallback, useState } from "react";
import { Text, View } from "react-native";
import { disciplineSafetyNote, localDate } from "@lifeos/business-logic";
import { createDisciplineTracker, deleteDisciplineLog, getDisciplineOverview, logDiscipline, setDisciplineTrackerActive } from "@lifeos/database";
import { disciplineLogSchema, disciplineTrackerSchema } from "@lifeos/validation";
import { Banner, Button, Card, Chip, Field, H2, Input, Muted, Screen } from "@/components/ui";
import { TrendChart } from "@/components/trend-chart";
import { RemoveButton, ScreenHeader } from "@/components/screen-header";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { useLoader } from "@/lib/use-loader";

type Mode = "reduce" | "abstain" | "track";
const MODES: { v: Mode; l: string }[] = [
  { v: "reduce", l: "Cut down" },
  { v: "abstain", l: "Stop" },
  { v: "track", l: "Just track" },
];
const CATEGORIES = [
  { v: "screen_time", l: "Screen time" },
  { v: "alcohol", l: "Alcohol" },
  { v: "smoking", l: "Smoking" },
  { v: "cannabis", l: "Cannabis" },
  { v: "unwanted_habit", l: "Habit" },
  { v: "other", l: "Other" },
] as const;

function TrackerLog({ id, unit, mode, onLog }: { id: string; unit: string; mode: string; onLog: (q: number, relapse: boolean) => Promise<boolean> }) {
  const [q, setQ] = useState(mode === "abstain" ? "0" : "");
  const [relapse, setRelapse] = useState(false);
  return (
    <View className="gap-2">
      <View className="flex-row items-end gap-2">
        <View className="flex-1"><Field label={`Today (${unit})`}><Input value={q} onChangeText={setQ} keyboardType="decimal-pad" accessibilityLabel={`Amount for ${id}`} /></Field></View>
        <Button variant="secondary" title="Log" onPress={async () => {
          if (await onLog(Number(q), relapse)) {
            setQ(mode === "abstain" ? "0" : "");
            setRelapse(false);
          }
        }} />
      </View>
      <Chip label="Mark as a setback" selected={relapse} onPress={() => setRelapse(!relapse)} />
    </View>
  );
}

export default function Discipline() {
  const { profile } = useAuth();
  const today = localDate(profile?.timezone ?? "UTC");
  const { data, msg, setMsg, busy, run } = useLoader(useCallback(() => getDisciplineOverview(supabase, 30), []));
  const [name, setName] = useState("");
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]["v"]>("screen_time");
  const [mode, setMode] = useState<Mode>("reduce");
  const [unit, setUnit] = useState("times");
  const [limit, setLimit] = useState("");

  return (
    <Screen>
      <ScreenHeader title="Discipline" subtitle="Setbacks are part of change. Your progress still counts." />
      {msg ? <Banner message={msg.text} tone={msg.ok ? "success" : "danger"} /> : null}
      {data?.trackers.filter((t) => t.tracker.is_active).map((v) => {
        const t = v.tracker;
        const note = disciplineSafetyNote(t.category);
        return (
          <Card key={t.id} className="gap-3">
            <View className="flex-row items-center justify-between">
              <H2>{t.name}</H2>
              <Button small variant="ghost" title="Pause" onPress={() => void run(() => setDisciplineTrackerActive(supabase, t.id, false), "Tracker paused.")} />
            </View>
            <View className="flex-row gap-2">
              <View className="flex-1 rounded-xl bg-surface-2 px-3 py-2.5">
                <Text className="text-caption text-text-muted">{t.goal_mode === "abstain" ? "Days without" : "Days on track"}</Text>
                <Text className="text-[18px] font-semibold text-text">{v.streak ?? "—"}</Text>
              </View>
              <View className="flex-1 rounded-xl bg-surface-2 px-3 py-2.5">
                <Text className="text-caption text-text-muted">Good days (30)</Text>
                <Text className="text-[18px] font-semibold text-text">{v.goodDays?.logged ? `${v.goodDays.met}/${v.goodDays.logged}` : "—"}</Text>
              </View>
            </View>
            {v.daily.some((p) => p.value !== null) ? (
              <TrendChart data={v.daily} kind="bar" colorToken="accent" target={t.goal_mode === "reduce" && t.daily_limit !== null ? Number(t.daily_limit) : null} label={`${t.name}, last 30 days`} height={90} />
            ) : null}
            {v.recent.some((l) => l.is_relapse) ? <Muted>One setback doesn't undo the work you've put in.</Muted> : null}
            <TrackerLog
              id={t.id}
              unit={t.unit}
              mode={t.goal_mode}
              onLog={(quantity, isRelapse) => {
                const p = disciplineLogSchema.safeParse({ trackerId: t.id, logDate: today, quantity, isRelapse });
                if (!p.success) {
                  setMsg({ text: "Enter an amount.", ok: false });
                  return Promise.resolve(false);
                }
                return run(() => logDiscipline(supabase, p.data), "Logged.");
              }}
            />
            {v.recent.slice(0, 3).map((l) => (
              <View key={l.id} className="flex-row items-center border-t border-border pt-2">
                <Text className="flex-1 text-[13px] text-text-muted">
                  {l.log_date} · {Number(l.quantity)} {t.unit}{l.is_relapse ? " · setback" : ""}
                </Text>
                <RemoveButton label={`entry from ${l.log_date}`} onConfirm={() => void run(() => deleteDisciplineLog(supabase, l.id), "Entry removed.")} />
              </View>
            ))}
            {note ? <Muted className="text-caption">{note}</Muted> : null}
          </Card>
        );
      })}
      <Card className="gap-3">
        <H2>New tracker</H2>
        <Field label="Name"><Input value={name} onChangeText={setName} placeholder="Social media, alcohol…" /></Field>
        <View className="flex-row flex-wrap gap-2">
          {CATEGORIES.map((c) => <Chip key={c.v} label={c.l} selected={category === c.v} onPress={() => setCategory(c.v)} />)}
        </View>
        <View className="flex-row flex-wrap gap-2">
          {MODES.map((m) => <Chip key={m.v} label={m.l} selected={mode === m.v} onPress={() => setMode(m.v)} />)}
        </View>
        <View className="flex-row gap-3">
          <View className="flex-1"><Field label="Unit"><Input value={unit} onChangeText={setUnit} /></Field></View>
          {mode === "reduce" ? <View className="flex-1"><Field label="Daily limit"><Input value={limit} onChangeText={setLimit} keyboardType="decimal-pad" /></Field></View> : null}
        </View>
        <Button title="Create tracker" loading={busy} onPress={async () => {
          const p = disciplineTrackerSchema.safeParse({ name, category, unit: unit || "times", goalMode: mode, dailyLimit: limit === "" ? null : Number(limit), startedOn: today });
          if (!p.success) return setMsg({ text: p.error.issues[0]?.message ?? "Check the tracker.", ok: false });
          if (await run(() => createDisciplineTracker(supabase, p.data), "Tracker created.")) {
            setName("");
            setLimit("");
          }
        }} />
      </Card>
      <Muted className="text-caption">LIFEOS doesn't give withdrawal or detox advice. A doctor or local support service can help you make a safe plan.</Muted>
    </Screen>
  );
}
