import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import {
  addDays,
  BMI_DISCLAIMER,
  BODY_MEASUREMENT_LABELS,
  BODY_MEASUREMENTS,
  bloodPressureAlert,
  cmToIn,
  formatBodyMeasurement,
  inToCm,
  restingHeartRateAlert,
  VITALS_DISCLAIMER,
  type BodyMeasurement,
  type VitalsAlert,
  flOzToMl,
  formatDuration,
  formatVolume,
  formatWeight,
  isAllowedLogDate,
  kgToLb,
  lbToKg,
  localDate,
  moodLabel,
  type TrendRange,
} from "@lifeos/business-logic";
import {
  addHealthMetric,
  addWater,
  addWorkout,
  deleteHealthMetric,
  deleteMoodLog,
  deleteSleepLog,
  deleteWaterLog,
  deleteWorkoutLog,
  getActivityHistory,
  getBodyHistory,
  getVitalsHistory,
  getMoodHistory,
  getSleepHistory,
  getWaterHistory,
  getWeightHistory,
  logSleep,
  refreshPastSummary,
  upsertMood,
  type ActivityHistory,
  type BodyHistory,
  type VitalsHistory,
  type MoodHistory,
  type SleepHistory,
  type WaterHistory,
  type WeightHistory,
} from "@lifeos/database";
import {
  bloodPressureSchema,
  bodyMeasurementSchema,
  exerciseLogSchema,
  moodLogSchema,
  restingHeartRateSchema,
  sleepLogSchema,
  stepsLogSchema,
  waterLogSchema,
  weightLogSchema,
} from "@lifeos/validation";
import { Banner, Button, Card, Chip, Field, H1, H2, Input, Muted, Screen } from "@/components/ui";
import { TrendChart } from "@/components/trend-chart";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

type Section = "sleep" | "water" | "weight" | "mood" | "activity" | "vitals" | "body";
const SECTIONS: { key: Section; label: string }[] = [
  { key: "sleep", label: "Sleep" },
  { key: "water", label: "Water" },
  { key: "weight", label: "Weight" },
  { key: "mood", label: "Mood" },
  { key: "activity", label: "Activity" },
  { key: "vitals", label: "Vitals" },
  { key: "body", label: "Body" },
];
const RANGES: TrendRange[] = [7, 30, 90];
const DAY_CHOICES = [
  { offset: 0, label: "Today" },
  { offset: -1, label: "Yesterday" },
  { offset: -2, label: "2 days ago" },
];

type History =
  | { kind: "sleep"; data: SleepHistory }
  | { kind: "water"; data: WaterHistory }
  | { kind: "weight"; data: WeightHistory }
  | { kind: "mood"; data: MoodHistory }
  | { kind: "activity"; data: ActivityHistory }
  | { kind: "vitals"; data: VitalsHistory }
  | { kind: "body"; data: BodyHistory };

function AlertNote({ alert }: { alert: VitalsAlert | null }) {
  if (!alert) return null;
  return (
    <View className={alert.level === "urgent" ? "rounded-xl border border-danger/30 bg-danger/10 p-3" : "rounded-xl border border-warning/30 bg-warning/10 p-3"}>
      <Text className={alert.level === "urgent" ? "text-[13px] text-danger" : "text-[13px] text-text"}>{alert.message}</Text>
    </View>
  );
}

function Stat({ label, value, sub }: { label: string; value: string | null; sub?: string }) {
  return (
    <View className="flex-1 rounded-xl bg-surface-2 px-3 py-2.5">
      <Text className="text-caption text-text-muted">{label}</Text>
      <Text className="text-[18px] font-semibold text-text">{value ?? "—"}</Text>
      {sub ? <Text className="text-[11px] text-text-subtle" numberOfLines={1}>{sub}</Text> : null}
    </View>
  );
}

function EntryRow({ title, sub, onDelete }: { title: string; sub: string; onDelete: () => Promise<void> }) {
  const [confirm, setConfirm] = useState(false);
  return (
    <View className="flex-row items-center justify-between border-b border-border py-2.5">
      <View className="flex-1 pr-2">
        <Text className="text-[14px] font-medium text-text">{title}</Text>
        <Text className="text-caption text-text-muted" numberOfLines={1}>{sub}</Text>
      </View>
      {confirm ? (
        <View className="flex-row gap-2">
          <Pressable accessibilityRole="button" onPress={() => void onDelete()} className="rounded-lg bg-danger/10 px-2.5 py-1.5">
            <Text className="text-[12px] font-medium text-danger">Delete</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => setConfirm(false)} className="px-2 py-1.5">
            <Text className="text-[12px] text-text-muted">Keep</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${title}`} onPress={() => setConfirm(true)} className="px-2 py-1.5">
          <Text className="text-[12px] text-text-subtle">Remove</Text>
        </Pressable>
      )}
    </View>
  );
}

const shortDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

export default function Health() {
  const { profile, session } = useAuth();
  const tz = profile?.timezone ?? "UTC";
  const imperial = profile?.unit_system === "imperial";
  const units = imperial ? "imperial" : "metric";
  const [section, setSection] = useState<Section>("sleep");
  const [range, setRange] = useState<TrendRange>(7);
  const [history, setHistory] = useState<History | null>(null);
  const [dayOffset, setDayOffset] = useState(0);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  // Form state
  const [weight, setWeight] = useState("");
  const [bed, setBed] = useState("23:00");
  const [wake, setWake] = useState("07:00");
  const [quality, setQuality] = useState<number | null>(null);
  const [water, setWater] = useState("");
  const [mood, setMood] = useState<number | null>(null);
  const [energy, setEnergy] = useState<number | null>(null);
  const [stress, setStress] = useState<number | null>(null);
  const [steps, setSteps] = useState("");
  const [workout, setWorkout] = useState("");
  const [minutes, setMinutes] = useState("");
  const [systolic, setSystolic] = useState("");
  const [diastolic, setDiastolic] = useState("");
  const [bpm, setBpm] = useState("");
  const [vitalsAlert, setVitalsAlert] = useState<VitalsAlert | null>(null);
  const [bodyType, setBodyType] = useState<BodyMeasurement>("waist_cm");
  const [bodyValue, setBodyValue] = useState("");

  const today = localDate(tz);
  const entryDate = addDays(today, dayOffset);

  const load = useCallback(async () => {
    try {
      if (section === "sleep") setHistory({ kind: "sleep", data: await getSleepHistory(supabase, range) });
      else if (section === "water") setHistory({ kind: "water", data: await getWaterHistory(supabase, range) });
      else if (section === "weight") setHistory({ kind: "weight", data: await getWeightHistory(supabase, range) });
      else if (section === "mood") setHistory({ kind: "mood", data: await getMoodHistory(supabase, range) });
      else if (section === "activity") setHistory({ kind: "activity", data: await getActivityHistory(supabase, range) });
      else if (section === "vitals") setHistory({ kind: "vitals", data: await getVitalsHistory(supabase, range) });
      else setHistory({ kind: "body", data: await getBodyHistory(supabase, range) });
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : "Could not load your history.", ok: false });
    }
  }, [section, range]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function run(fn: () => Promise<unknown>, success: string, date = entryDate) {
    if (!isAllowedLogDate(date, today)) return setMsg({ text: "Pick today or a recent day.", ok: false });
    setBusy(true);
    try {
      await fn();
      if (date !== today && session?.user.id) await refreshPastSummary(supabase, session.user.id, date).catch(() => {});
      setMsg({ text: success, ok: true });
      await load();
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : "Could not save.", ok: false });
    } finally {
      setBusy(false);
    }
  }

  const select = (s: Section) => {
    setSection(s);
    setHistory(null);
    setMsg(null);
    setVitalsAlert(null);
    setDayOffset(0);
  };

  const DayPicker = (
    <View className="flex-row flex-wrap gap-2">
      {DAY_CHOICES.map((d) => (
        <Chip key={d.offset} label={d.label} selected={dayOffset === d.offset} onPress={() => setDayOffset(d.offset)} />
      ))}
    </View>
  );
  const kg = (v: number) => Math.round((imperial ? kgToLb(v) : v) * 10) / 10;

  return (
    <Screen>
      <View className="pt-2">
        <H1>Health</H1>
        <Muted>Your own entries over time. Days you didn't log stay blank, never zero.</Muted>
      </View>

      <View className="flex-row flex-wrap gap-2">
        {SECTIONS.map((s) => (
          <Chip key={s.key} label={s.label} selected={section === s.key} onPress={() => select(s.key)} />
        ))}
      </View>
      <View className="flex-row gap-2">
        {RANGES.map((r) => (
          <Chip key={r} label={`${r} days`} selected={range === r} onPress={() => setRange(r)} />
        ))}
      </View>

      {msg ? <Banner message={msg.text} tone={msg.ok ? "success" : "danger"} /> : null}

      {history?.kind === "sleep" ? (
        <>
          <Card className="gap-3">
            <H2>Sleep</H2>
            <View className="flex-row gap-2">
              <Stat label="Average" value={history.data.stats.average === null ? null : formatDuration(Math.round(history.data.stats.average))} sub={`${history.data.stats.loggedDays} of ${history.data.stats.totalDays} nights`} />
              <Stat
                label="On target"
                value={history.data.target?.logged ? `${history.data.target.met}/${history.data.target.logged}` : null}
                sub={history.data.targetMinutes ? `Target ${formatDuration(history.data.targetMinutes)}` : "No target"}
              />
              <Stat label="Consistency" value={history.data.consistency === null ? null : `${history.data.consistency}`} sub={history.data.consistency === null ? "Needs 3 nights" : "out of 100"} />
            </View>
            {history.data.stats.loggedDays ? (
              <TrendChart data={history.data.duration} kind="bar" colorToken="sleep" target={history.data.targetMinutes} label="Nightly sleep chart" />
            ) : (
              <Muted>No nights logged in this range yet.</Muted>
            )}
          </Card>
          <Card className="gap-3">
            <H2>Log sleep</H2>
            <Muted className="text-caption">Morning you woke up</Muted>
            {DayPicker}
            <View className="flex-row gap-3">
              <View className="flex-1"><Field label="Bedtime (HH:MM)"><Input value={bed} onChangeText={setBed} maxLength={5} /></Field></View>
              <View className="flex-1"><Field label="Woke up (HH:MM)"><Input value={wake} onChangeText={setWake} maxLength={5} /></Field></View>
            </View>
            <View className="flex-row flex-wrap gap-2">
              {[1, 2, 3, 4, 5].map((q) => <Chip key={q} label={`Quality ${q}`} selected={quality === q} onPress={() => setQuality(quality === q ? null : q)} />)}
            </View>
            <Button title="Save sleep" loading={busy} onPress={() => {
              const p = sleepLogSchema.safeParse({ wakeDate: entryDate, bedtime: bed, wakeTime: wake, quality });
              if (!p.success) return setMsg({ text: "Use HH:MM times, e.g. 23:30 and 07:00.", ok: false });
              void run(() => logSleep(supabase, p.data, tz), "Sleep saved.");
            }} />
          </Card>
          <Card>
            <H2>Entries</H2>
            {history.data.entries.slice(0, 15).map((e) => (
              <EntryRow key={e.id} title={e.duration_minutes === null ? "Sleep" : formatDuration(e.duration_minutes)} sub={`${shortDate(e.sleep_date)}${e.quality ? ` · Quality ${e.quality}/5` : ""}`} onDelete={() => run(() => deleteSleepLog(supabase, e.id), "Entry removed.", e.sleep_date)} />
            ))}
            {!history.data.entries.length ? <Muted className="py-2">No entries in this range.</Muted> : null}
          </Card>
        </>
      ) : null}

      {history?.kind === "water" ? (
        <>
          <Card className="gap-3">
            <H2>Hydration</H2>
            <View className="flex-row gap-2">
              <Stat label="Today" value={history.data.todayTotalMl === null ? null : formatVolume(history.data.todayTotalMl, units)} sub={history.data.targetMl ? `of ${formatVolume(history.data.targetMl, units)}` : "No target"} />
              <Stat label="Daily avg" value={history.data.stats.average === null ? null : formatVolume(Math.round(history.data.stats.average), units)} sub={`${history.data.stats.loggedDays} days logged`} />
              <Stat label="On target" value={history.data.target?.logged ? `${history.data.target.met}/${history.data.target.logged}` : null} sub="logged days" />
            </View>
            {history.data.stats.loggedDays ? (
              <TrendChart data={history.data.daily} kind="bar" colorToken="water" target={history.data.targetMl} label="Daily water chart" />
            ) : (
              <Muted>No water logged in this range yet.</Muted>
            )}
          </Card>
          <Card className="gap-3">
            <H2>Add water</H2>
            {DayPicker}
            <View className="flex-row gap-2">
              {(imperial ? [8, 16, 24] : [250, 500, 750]).map((a) => (
                <View key={a} className="flex-1">
                  <Button variant="secondary" small title={`+${a} ${imperial ? "fl oz" : "ml"}`} disabled={busy} onPress={() => {
                    const ml = Math.round(imperial ? flOzToMl(a) : a);
                    void run(() => addWater(supabase, ml, entryDate), "Water added.");
                  }} />
                </View>
              ))}
            </View>
            <View className="flex-row items-end gap-2">
              <View className="flex-1"><Field label={`Other amount (${imperial ? "fl oz" : "ml"})`}><Input value={water} onChangeText={setWater} keyboardType="number-pad" /></Field></View>
              <Button variant="secondary" title="Add" loading={busy} onPress={() => {
                const ml = Math.round(imperial ? flOzToMl(Number(water)) : Number(water));
                const p = waterLogSchema.safeParse({ amountMl: ml, logDate: entryDate });
                if (!p.success || !water) return setMsg({ text: "Enter an amount.", ok: false });
                void run(() => addWater(supabase, p.data.amountMl, p.data.logDate), "Water added.");
                setWater("");
              }} />
            </View>
          </Card>
          <Card>
            <H2>Entries</H2>
            {history.data.entries.slice(0, 15).map((e) => (
              <EntryRow key={e.id} title={formatVolume(e.amount_ml, units)} sub={shortDate(e.log_date)} onDelete={() => run(() => deleteWaterLog(supabase, e.id), "Entry removed.", e.log_date)} />
            ))}
            {!history.data.entries.length ? <Muted className="py-2">No entries in this range.</Muted> : null}
          </Card>
        </>
      ) : null}

      {history?.kind === "weight" ? (
        <>
          <Card className="gap-3">
            <H2>Weight</H2>
            <View className="flex-row gap-2">
              <Stat label="Latest" value={history.data.latest ? formatWeight(history.data.latest.kg, units) : null} sub={history.data.latest ? shortDate(history.data.latest.date) : "No entries"} />
              <Stat
                label="Change"
                value={history.data.change ? `${history.data.change.changeKg > 0 ? "+" : ""}${kg(history.data.change.changeKg).toFixed(1)}` : null}
                sub={history.data.change ? `${imperial ? "lb" : "kg"} in ${range} days` : "Needs 2 days"}
              />
              <Stat label="BMI" value={history.data.latest?.bmi ? history.data.latest.bmi.toFixed(1) : null} sub="Screening only" />
            </View>
            {history.data.stats.loggedDays ? (
              <TrendChart
                data={history.data.daily.map((p) => ({ date: p.date, value: p.value === null ? null : kg(p.value) }))}
                kind="line"
                colorToken="activity"
                domain={[Math.floor(kg(history.data.stats.min!) - 1), Math.ceil(kg(history.data.stats.max!) + 1)]}
                label="Weight chart"
              />
            ) : (
              <Muted>No measurements in this range yet.</Muted>
            )}
            <Muted className="text-caption">{BMI_DISCLAIMER}</Muted>
          </Card>
          <Card className="gap-3">
            <H2>Add a measurement</H2>
            {DayPicker}
            <Field label={`Weight (${imperial ? "lb" : "kg"})`} hint="Added to your history. Earlier measurements are never overwritten.">
              <Input value={weight} onChangeText={setWeight} keyboardType="decimal-pad" />
            </Field>
            <Button title="Save weight" loading={busy} onPress={() => {
              const value = Math.round((imperial ? lbToKg(Number(weight)) : Number(weight)) * 10) / 10;
              const p = weightLogSchema.safeParse({ weightKg: value, logDate: entryDate });
              if (!p.success) return setMsg({ text: "Enter a realistic weight.", ok: false });
              void run(() => addHealthMetric(supabase, { metricType: "weight_kg", value: p.data.weightKg, unit: "kg", logDate: p.data.logDate }), "Weight saved.");
              setWeight("");
            }} />
          </Card>
          <Card>
            <H2>Measurements</H2>
            {history.data.entries.slice(0, 15).map((e) => (
              <EntryRow key={e.id} title={formatWeight(e.value, units)} sub={shortDate(e.log_date)} onDelete={() => run(() => deleteHealthMetric(supabase, e.id), "Measurement removed.", e.log_date)} />
            ))}
            {!history.data.entries.length ? <Muted className="py-2">No measurements in this range.</Muted> : null}
          </Card>
        </>
      ) : null}

      {history?.kind === "mood" ? (
        <>
          <Card className="gap-3">
            <H2>Mood</H2>
            <View className="flex-row gap-2">
              <Stat label="Average" value={history.data.stats.mood.average === null ? null : `${history.data.stats.mood.average.toFixed(1)}/5`} sub={history.data.stats.mood.average === null ? "No check-ins" : moodLabel(history.data.stats.mood.average)} />
              <Stat label="Energy" value={history.data.stats.energy.average === null ? null : `${history.data.stats.energy.average.toFixed(1)}/5`} />
              <Stat label="Stress" value={history.data.stats.stress.average === null ? null : `${history.data.stats.stress.average.toFixed(1)}/5`} sub="lower is calmer" />
            </View>
            {history.data.stats.mood.loggedDays ? (
              <TrendChart data={history.data.mood} kind="line" colorToken="mental" domain={[1, 5]} label="Mood chart" />
            ) : (
              <Muted>No check-ins in this range yet.</Muted>
            )}
            {history.data.entries.length >= 3 && history.data.entries.slice(0, 5).every((e) => e.mood <= 2) ? (
              <View className="rounded-xl border border-mental/30 bg-mental/5 p-3">
                <Text className="text-[13px] font-semibold text-text">Your last few check-ins have been low.</Text>
                <Text className="text-[13px] text-text-muted">
                  Talking with someone you trust, or a doctor or counsellor, can help. If you ever feel unsafe, contact your local emergency number or a crisis line right away.
                </Text>
              </View>
            ) : null}
          </Card>
          <Card className="gap-3">
            <H2>Check in</H2>
            {DayPicker}
            <Muted>Mood</Muted>
            <View className="flex-row flex-wrap gap-2">
              {["Very low", "Low", "Okay", "Good", "Great"].map((l, i) => <Chip key={l} label={l} selected={mood === i + 1} onPress={() => setMood(i + 1)} />)}
            </View>
            <Muted>Energy (optional)</Muted>
            <View className="flex-row gap-2">
              {[1, 2, 3, 4, 5].map((n) => <Chip key={n} label={String(n)} selected={energy === n} onPress={() => setEnergy(energy === n ? null : n)} />)}
            </View>
            <Muted>Stress (optional)</Muted>
            <View className="flex-row gap-2">
              {[1, 2, 3, 4, 5].map((n) => <Chip key={n} label={String(n)} selected={stress === n} onPress={() => setStress(stress === n ? null : n)} />)}
            </View>
            <Button title="Save check-in" loading={busy} disabled={mood === null} onPress={() => {
              const p = moodLogSchema.safeParse({ logDate: entryDate, mood, energy, stress });
              if (!p.success) return setMsg({ text: "Choose how you feel.", ok: false });
              void run(() => upsertMood(supabase, p.data), "Check-in saved.");
              setMood(null);
              setEnergy(null);
              setStress(null);
            }} />
          </Card>
          <Card>
            <H2>Recent check-ins</H2>
            {history.data.entries.slice(0, 15).map((e) => (
              <EntryRow key={e.id} title={`${moodLabel(e.mood)} (${e.mood}/5)`} sub={shortDate(e.log_date)} onDelete={() => run(() => deleteMoodLog(supabase, e.id), "Check-in removed.", e.log_date)} />
            ))}
            {!history.data.entries.length ? <Muted className="py-2">No check-ins in this range.</Muted> : null}
          </Card>
        </>
      ) : null}

      {history?.kind === "activity" ? (
        <>
          <Card className="gap-3">
            <H2>Activity</H2>
            <View className="flex-row gap-2">
              <Stat label="Avg steps" value={history.data.stepStats.average === null ? null : Math.round(history.data.stepStats.average).toLocaleString()} sub={`${history.data.stepStats.loggedDays} days logged`} />
              <Stat label="Step target" value={history.data.stepsTarget?.logged ? `${history.data.stepsTarget.met}/${history.data.stepsTarget.logged}` : null} sub={history.data.stepTarget ? `${history.data.stepTarget.toLocaleString()} a day` : "No target"} />
              <Stat label="Exercise" value={history.data.totalExerciseMinutes === null ? null : `${history.data.totalExerciseMinutes} min`} sub={`${history.data.exerciseStats.loggedDays} active days`} />
            </View>
            {history.data.stepStats.loggedDays ? (
              <TrendChart data={history.data.steps} kind="bar" colorToken="nutrition" target={history.data.stepTarget} label="Daily steps chart" />
            ) : (
              <Muted>No steps logged in this range yet.</Muted>
            )}
            {history.data.exerciseStats.loggedDays ? (
              <TrendChart data={history.data.exercise} kind="bar" colorToken="activity" target={history.data.exerciseTargetMinutes} label="Daily exercise minutes chart" height={110} />
            ) : null}
          </Card>
          <Card className="gap-3">
            <H2>Log activity</H2>
            {DayPicker}
            <Field label="Steps for the day" hint="The highest count of each day is used."><Input value={steps} onChangeText={setSteps} keyboardType="number-pad" /></Field>
            <Button variant="secondary" title="Save steps" loading={busy} onPress={() => {
              const p = stepsLogSchema.safeParse({ steps: Number(steps), logDate: entryDate });
              if (!p.success || steps === "") return setMsg({ text: "Enter a step count.", ok: false });
              void run(() => addHealthMetric(supabase, { metricType: "steps", value: p.data.steps, unit: "steps", logDate: p.data.logDate }), "Steps saved.");
              setSteps("");
            }} />
            <View className="flex-row gap-3">
              <View className="flex-[2]"><Field label="Workout"><Input value={workout} onChangeText={setWorkout} placeholder="Walk, gym…" /></Field></View>
              <View className="flex-1"><Field label="Minutes"><Input value={minutes} onChangeText={setMinutes} keyboardType="number-pad" /></Field></View>
            </View>
            <Button variant="secondary" title="Add workout" loading={busy} onPress={() => {
              const p = exerciseLogSchema.safeParse({ workoutType: workout || "Workout", durationMinutes: Number(minutes), logDate: entryDate });
              if (!p.success) return setMsg({ text: "Enter workout minutes.", ok: false });
              void run(() => addWorkout(supabase, p.data), "Workout saved.");
              setWorkout("");
              setMinutes("");
            }} />
          </Card>
          <Card>
            <H2>Workouts</H2>
            {history.data.workouts.slice(0, 15).map((w) => (
              <EntryRow key={w.id} title={`${w.workout_type} · ${w.duration_minutes} min`} sub={shortDate(w.log_date)} onDelete={() => run(() => deleteWorkoutLog(supabase, w.id), "Workout removed.", w.log_date)} />
            ))}
            {!history.data.workouts.length ? <Muted className="py-2">No workouts in this range.</Muted> : null}
          </Card>
        </>
      ) : null}

      {history?.kind === "vitals" ? (
        <>
          <Card className="gap-3">
            <H2>Vitals</H2>
            <View className="flex-row gap-2">
              <Stat
                label="Latest BP"
                value={history.data.latestBloodPressure?.value_secondary != null ? `${Math.round(Number(history.data.latestBloodPressure.value))}/${Math.round(Number(history.data.latestBloodPressure.value_secondary))}` : null}
                sub={history.data.latestBloodPressure ? shortDate(history.data.latestBloodPressure.log_date) : "No readings"}
              />
              <Stat label="Latest resting HR" value={history.data.latestHeartRate ? `${Math.round(Number(history.data.latestHeartRate.value))} bpm` : null} sub={history.data.latestHeartRate ? shortDate(history.data.latestHeartRate.log_date) : "No readings"} />
            </View>
            {history.data.systolicStats.loggedDays ? (
              <>
                <Muted className="text-caption">Systolic, daily average (mmHg)</Muted>
                <TrendChart
                  data={history.data.systolic}
                  kind="line"
                  colorToken="danger"
                  domain={[Math.max(40, Math.floor(history.data.systolicStats.min! - 10)), Math.ceil(history.data.systolicStats.max! + 10)]}
                  label="Systolic blood pressure chart"
                  height={110}
                />
              </>
            ) : null}
            {history.data.heartRateStats.loggedDays ? (
              <>
                <Muted className="text-caption">Resting heart rate, daily average (bpm)</Muted>
                <TrendChart
                  data={history.data.heartRate}
                  kind="line"
                  colorToken="mental"
                  domain={[Math.max(20, Math.floor(history.data.heartRateStats.min! - 5)), Math.ceil(history.data.heartRateStats.max! + 5)]}
                  label="Resting heart rate chart"
                  height={110}
                />
              </>
            ) : null}
            {!history.data.systolicStats.loggedDays && !history.data.heartRateStats.loggedDays ? <Muted>No readings in this range yet.</Muted> : null}
          </Card>
          <Card className="gap-3">
            <H2>Add a reading</H2>
            {DayPicker}
            <View className="flex-row gap-3">
              <View className="flex-1"><Field label="Systolic (top)"><Input value={systolic} onChangeText={setSystolic} keyboardType="number-pad" /></Field></View>
              <View className="flex-1"><Field label="Diastolic (bottom)"><Input value={diastolic} onChangeText={setDiastolic} keyboardType="number-pad" /></Field></View>
            </View>
            <Button title="Save blood pressure" loading={busy} onPress={() => {
              const p = bloodPressureSchema.safeParse({ systolic: Number(systolic), diastolic: Number(diastolic), logDate: entryDate });
              if (!p.success || !systolic || !diastolic) return setMsg({ text: p.success ? "Enter both numbers." : p.error.issues[0]?.message ?? "Check the numbers.", ok: false });
              setVitalsAlert(bloodPressureAlert(p.data.systolic, p.data.diastolic));
              void run(() => addHealthMetric(supabase, { metricType: "blood_pressure_mmhg", value: p.data.systolic, valueSecondary: p.data.diastolic, unit: "mmHg", logDate: p.data.logDate }), "Blood pressure saved.");
              setSystolic("");
              setDiastolic("");
            }} />
            <Field label="Resting heart rate (bpm)"><Input value={bpm} onChangeText={setBpm} keyboardType="number-pad" /></Field>
            <Button variant="secondary" title="Save heart rate" loading={busy} onPress={() => {
              const p = restingHeartRateSchema.safeParse({ bpm: Number(bpm), logDate: entryDate });
              if (!p.success || !bpm) return setMsg({ text: "Enter 20 to 250 bpm.", ok: false });
              setVitalsAlert(restingHeartRateAlert(p.data.bpm));
              void run(() => addHealthMetric(supabase, { metricType: "resting_heart_rate_bpm", value: p.data.bpm, unit: "bpm", logDate: p.data.logDate }), "Heart rate saved.");
              setBpm("");
            }} />
            <AlertNote alert={vitalsAlert} />
          </Card>
          <Card>
            <H2>Readings</H2>
            {history.data.entries.slice(0, 15).map((e) => (
              <EntryRow
                key={e.id}
                title={e.metric_type === "blood_pressure_mmhg" ? `${Math.round(Number(e.value))}/${Math.round(Number(e.value_secondary))} mmHg` : `${Math.round(Number(e.value))} bpm resting`}
                sub={shortDate(e.log_date)}
                onDelete={() => run(() => deleteHealthMetric(supabase, e.id), "Reading removed.", e.log_date)}
              />
            ))}
            {!history.data.entries.length ? <Muted className="py-2">No readings in this range.</Muted> : null}
            <Muted className="pt-2 text-caption">{VITALS_DISCLAIMER}</Muted>
          </Card>
        </>
      ) : null}

      {history?.kind === "body" ? (
        <>
          <Card className="gap-3">
            <H2>Body measurements</H2>
            <View className="flex-row flex-wrap gap-2">
              {BODY_MEASUREMENTS.map((t) => <Chip key={t} label={BODY_MEASUREMENT_LABELS[t]} selected={bodyType === t} onPress={() => setBodyType(t)} />)}
            </View>
            {(() => {
              const m = history.data.measurements.find((x) => x.type === bodyType)!;
              const conv = (v: number) => (bodyType === "body_fat_pct" || !imperial ? v : cmToIn(v));
              const vals = m.daily.map((p) => p.value).filter((v): v is number => v !== null).map(conv);
              return (
                <>
                  <View className="flex-row gap-2">
                    <Stat label="Latest" value={m.latest ? formatBodyMeasurement(bodyType, m.latest.value, units) : null} sub={m.latest ? shortDate(m.latest.date) : "Not measured"} />
                    <Stat
                      label="Change"
                      value={m.change === null ? null : `${m.change > 0 ? "+" : ""}${conv(m.change).toFixed(1)}`}
                      sub={m.change === null ? "Needs 2 days" : `${bodyType === "body_fat_pct" ? "points" : imperial ? "in" : "cm"} in ${range} days`}
                    />
                  </View>
                  {vals.length ? (
                    <TrendChart
                      data={m.daily.map((p) => ({ date: p.date, value: p.value === null ? null : conv(p.value) }))}
                      kind="line"
                      colorToken="personal"
                      domain={[Math.floor(Math.min(...vals) - 2), Math.ceil(Math.max(...vals) + 2)]}
                      label={`${BODY_MEASUREMENT_LABELS[bodyType]} chart`}
                    />
                  ) : (
                    <Muted>No {BODY_MEASUREMENT_LABELS[bodyType].toLowerCase()} measurements in this range yet.</Muted>
                  )}
                </>
              );
            })()}
          </Card>
          <Card className="gap-3">
            <H2>Add {BODY_MEASUREMENT_LABELS[bodyType].toLowerCase()}</H2>
            {DayPicker}
            <Field label={`Value (${bodyType === "body_fat_pct" ? "%" : imperial ? "in" : "cm"})`}>
              <Input value={bodyValue} onChangeText={setBodyValue} keyboardType="decimal-pad" />
            </Field>
            <Button title="Save measurement" loading={busy} onPress={() => {
              const raw = Number(bodyValue);
              const value = bodyType !== "body_fat_pct" && imperial ? Math.round(inToCm(raw) * 10) / 10 : raw;
              const p = bodyMeasurementSchema.safeParse({ type: bodyType, value, logDate: entryDate });
              if (!p.success || !bodyValue) return setMsg({ text: p.success ? "Enter a value." : p.error.issues[0]?.message ?? "Check the value.", ok: false });
              void run(() => addHealthMetric(supabase, { metricType: p.data.type, value: p.data.value, unit: p.data.type === "body_fat_pct" ? "%" : "cm", logDate: p.data.logDate }), "Measurement saved.");
              setBodyValue("");
            }} />
          </Card>
          <Card>
            <H2>Measurements</H2>
            {history.data.entries.slice(0, 15).map((e) => (
              <EntryRow
                key={e.id}
                title={`${BODY_MEASUREMENT_LABELS[e.metric_type as BodyMeasurement]} · ${formatBodyMeasurement(e.metric_type as BodyMeasurement, Number(e.value), units)}`}
                sub={shortDate(e.log_date)}
                onDelete={() => run(() => deleteHealthMetric(supabase, e.id), "Measurement removed.", e.log_date)}
              />
            ))}
            {!history.data.entries.length ? <Muted className="py-2">No measurements in this range.</Muted> : null}
          </Card>
        </>
      ) : null}

      {history === null ? <Muted>Loading…</Muted> : null}
      <Muted className="text-caption">LIFEOS does not provide medical advice.</Muted>
    </Screen>
  );
}
