import { Redirect, router } from "expo-router";
import { getCalendars } from "expo-localization";
import { useState } from "react";
import { View } from "react-native";
import { feetInchesToCm, flOzToMl, lbToKg, localDate } from "@lifeos/business-logic";
import { completeOnboarding, DataError } from "@lifeos/database";
import { fieldErrors, onboardingSchema } from "@lifeos/validation";
import { Banner, Button, Card, Chip, Field, H1, H2, Input, Muted, Screen } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

const FITNESS_GOALS = ["Lose weight", "Build strength", "Improve endurance", "Move more daily", "Sleep better", "Reduce stress", "Eat healthier"];
const STARTER_HABITS = ["Drink water on waking", "Morning stretch", "10-minute walk", "Read 10 pages", "Meditate 5 minutes", "No phone in bed", "Plan tomorrow"];

export default function Onboarding() {
  const { session, profile, refreshProfile } = useAuth();
  const [name, setName] = useState(profile?.display_name ?? "");
  const [units, setUnits] = useState<"metric" | "imperial">("metric");
  const [height, setHeight] = useState("");
  const [heightIn, setHeightIn] = useState("");
  const [weight, setWeight] = useState("");
  const [sleepHours, setSleepHours] = useState("8");
  const [water, setWater] = useState("2500");
  const [steps, setSteps] = useState("8000");
  const [exercise, setExercise] = useState("30");
  const [goals, setGoals] = useState<string[]>([]);
  const [habits, setHabits] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const timezone = getCalendars()[0]?.timeZone ?? "UTC";

  if (!session) return <Redirect href="/sign-in" />;
  if (profile?.onboarding_completed_at) return <Redirect href="/(tabs)" />;

  const toggle = (list: string[], set: (v: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const num = (v: string) => (v.trim() === "" ? null : Number(v));

  async function submit() {
    const h = units === "metric" ? num(height) : height || heightIn ? feetInchesToCm(Number(height || 0), Number(heightIn || 0)) : null;
    const w = num(weight);
    const input = {
      displayName: name,
      heightCm: h === null ? null : Math.round(h * 10) / 10,
      weightKg: w === null ? null : Math.round((units === "metric" ? w : lbToKg(w)) * 10) / 10,
      unitSystem: units,
      timezone,
      sleepTargetMinutes: Math.round(Number(sleepHours) * 60),
      waterTargetMl: Math.round(units === "metric" ? Number(water) : flOzToMl(Number(water))),
      stepTarget: num(steps),
      exerciseTargetMinutes: num(exercise),
      fitnessGoals: goals,
      starterHabits: habits,
    };
    const parsed = onboardingSchema.safeParse(input);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return setError("Please check the highlighted fields.");
    }
    setSaving(true);
    try {
      await completeOnboarding(supabase, parsed.data, localDate(timezone));
      await refreshProfile();
      router.replace("/(tabs)");
    } catch (e) {
      setError(e instanceof DataError ? e.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen>
      <View className="gap-1 pt-4">
        <Muted className="font-semibold uppercase tracking-[2px] text-accent">Welcome to LIFEOS</Muted>
        <H1>Let's set up your system</H1>
        <Muted>Only your name is required. Timezone: {timezone}</Muted>
      </View>
      <Banner message={error} />
      <Card className="gap-4">
        <H2>About you</H2>
        <Field label="Name" error={errors.displayName}>
          <Input value={name} onChangeText={setName} />
        </Field>
        <View className="flex-row gap-2">
          <Chip label="Metric" selected={units === "metric"} onPress={() => { setUnits("metric"); setWater("2500"); }} />
          <Chip label="Imperial" selected={units === "imperial"} onPress={() => { setUnits("imperial"); setWater("85"); }} />
        </View>
      </Card>
      <Card className="gap-4">
        <H2>Body (optional)</H2>
        {units === "metric" ? (
          <Field label="Height (cm)" error={errors.heightCm}>
            <Input value={height} onChangeText={setHeight} keyboardType="decimal-pad" />
          </Field>
        ) : (
          <View className="flex-row gap-3">
            <View className="flex-1"><Field label="Height (ft)" error={errors.heightCm}><Input value={height} onChangeText={setHeight} keyboardType="number-pad" /></Field></View>
            <View className="flex-1"><Field label="(in)"><Input value={heightIn} onChangeText={setHeightIn} keyboardType="number-pad" /></Field></View>
          </View>
        )}
        <Field label={`Weight (${units === "metric" ? "kg" : "lb"})`} error={errors.weightKg}>
          <Input value={weight} onChangeText={setWeight} keyboardType="decimal-pad" />
        </Field>
      </Card>
      <Card className="gap-4">
        <H2>Targets</H2>
        <View className="flex-row gap-3">
          <View className="flex-1"><Field label="Sleep (hours)" error={errors.sleepTargetMinutes}><Input value={sleepHours} onChangeText={setSleepHours} keyboardType="decimal-pad" /></Field></View>
          <View className="flex-1"><Field label={`Water (${units === "metric" ? "ml" : "fl oz"})`} error={errors.waterTargetMl}><Input value={water} onChangeText={setWater} keyboardType="number-pad" /></Field></View>
        </View>
        <View className="flex-row gap-3">
          <View className="flex-1"><Field label="Steps" error={errors.stepTarget}><Input value={steps} onChangeText={setSteps} keyboardType="number-pad" /></Field></View>
          <View className="flex-1"><Field label="Exercise (min)" error={errors.exerciseTargetMinutes}><Input value={exercise} onChangeText={setExercise} keyboardType="number-pad" /></Field></View>
        </View>
        <Field label="Fitness goals">
          <View className="flex-row flex-wrap gap-2">
            {FITNESS_GOALS.map((g) => <Chip key={g} label={g} selected={goals.includes(g)} onPress={() => toggle(goals, setGoals, g)} />)}
          </View>
        </Field>
      </Card>
      <Card className="gap-4">
        <H2>Starter habits</H2>
        <View className="flex-row flex-wrap gap-2">
          {STARTER_HABITS.map((h) => <Chip key={h} label={h} selected={habits.includes(h)} onPress={() => toggle(habits, setHabits, h)} />)}
        </View>
      </Card>
      <Button title="Open my dashboard" onPress={submit} loading={saving} disabled={!name.trim()} />
    </Screen>
  );
}
