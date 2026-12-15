import { useState } from "react";
import { View } from "react-native";
import { BMI_DISCLAIMER, lbToKg, localDate } from "@lifeos/business-logic";
import { addHealthMetric, addWorkout, logSleep } from "@lifeos/database";
import { exerciseLogSchema, sleepLogSchema, stepsLogSchema, weightLogSchema } from "@lifeos/validation";
import { Banner, Button, Card, Chip, Field, H1, H2, Input, Muted, Screen } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

/** Phase 1 Health tab: manual logging. Charts and Health Connect arrive in Phases 2 and 4. */
export default function Health() {
  const { profile } = useAuth();
  const tz = profile?.timezone ?? "UTC";
  const imperial = profile?.unit_system === "imperial";
  const [weight, setWeight] = useState("");
  const [bed, setBed] = useState("23:00");
  const [wake, setWake] = useState("07:00");
  const [quality, setQuality] = useState<number | null>(null);
  const [steps, setSteps] = useState("");
  const [workout, setWorkout] = useState("");
  const [minutes, setMinutes] = useState("");
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<unknown>, success: string) {
    setBusy(true);
    try {
      await fn();
      setMsg({ text: success, ok: true });
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : "Could not save.", ok: false });
    } finally {
      setBusy(false);
    }
  }

  const today = () => localDate(tz);

  return (
    <Screen>
      <View className="pt-2">
        <H1>Health</H1>
        <Muted>Every entry is added to your history. Measurements are never overwritten.</Muted>
      </View>
      {msg ? <Banner message={msg.text} tone={msg.ok ? "success" : "danger"} /> : null}

      <Card className="gap-3">
        <H2>Weight</H2>
        <Field label={`Weight (${imperial ? "lb" : "kg"})`}>
          <Input value={weight} onChangeText={setWeight} keyboardType="decimal-pad" />
        </Field>
        <Button title="Save weight" loading={busy} onPress={() => {
          const kg = Math.round((imperial ? lbToKg(Number(weight)) : Number(weight)) * 10) / 10;
          const p = weightLogSchema.safeParse({ weightKg: kg, logDate: today() });
          if (!p.success) return setMsg({ text: "Enter a realistic weight.", ok: false });
          void run(() => addHealthMetric(supabase, { metricType: "weight_kg", value: p.data.weightKg, unit: "kg", logDate: p.data.logDate }), "Weight saved.");
          setWeight("");
        }} />
        <Muted className="text-caption">{BMI_DISCLAIMER}</Muted>
      </Card>

      <Card className="gap-3">
        <H2>Last night's sleep</H2>
        <View className="flex-row gap-3">
          <View className="flex-1"><Field label="Bedtime (HH:MM)"><Input value={bed} onChangeText={setBed} maxLength={5} /></Field></View>
          <View className="flex-1"><Field label="Woke up (HH:MM)"><Input value={wake} onChangeText={setWake} maxLength={5} /></Field></View>
        </View>
        <View className="flex-row flex-wrap gap-2">
          {[1, 2, 3, 4, 5].map((q) => <Chip key={q} label={`Quality ${q}`} selected={quality === q} onPress={() => setQuality(quality === q ? null : q)} />)}
        </View>
        <Button title="Save sleep" loading={busy} onPress={() => {
          const p = sleepLogSchema.safeParse({ wakeDate: today(), bedtime: bed, wakeTime: wake, quality });
          if (!p.success) return setMsg({ text: "Use HH:MM times, e.g. 23:30 and 07:00.", ok: false });
          void run(() => logSleep(supabase, p.data, tz), "Sleep saved.");
        }} />
      </Card>

      <Card className="gap-3">
        <H2>Activity</H2>
        <Field label="Steps so far today"><Input value={steps} onChangeText={setSteps} keyboardType="number-pad" /></Field>
        <Button variant="secondary" title="Save steps" loading={busy} onPress={() => {
          const p = stepsLogSchema.safeParse({ steps: Number(steps), logDate: today() });
          if (!p.success || steps === "") return setMsg({ text: "Enter a step count.", ok: false });
          void run(() => addHealthMetric(supabase, { metricType: "steps", value: p.data.steps, unit: "steps", logDate: p.data.logDate }), "Steps saved.");
          setSteps("");
        }} />
        <View className="flex-row gap-3">
          <View className="flex-[2]"><Field label="Exercise"><Input value={workout} onChangeText={setWorkout} placeholder="Walk, gym…" /></Field></View>
          <View className="flex-1"><Field label="Minutes"><Input value={minutes} onChangeText={setMinutes} keyboardType="number-pad" /></Field></View>
        </View>
        <Button variant="secondary" title="Add exercise" loading={busy} onPress={() => {
          const p = exerciseLogSchema.safeParse({ workoutType: workout || "Workout", durationMinutes: Number(minutes), logDate: today() });
          if (!p.success) return setMsg({ text: "Enter exercise minutes.", ok: false });
          void run(() => addWorkout(supabase, p.data), "Exercise saved.");
          setWorkout("");
          setMinutes("");
        }} />
      </Card>
    </Screen>
  );
}
