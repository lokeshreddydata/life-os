"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { feetInchesToCm, lbToKg, mlToFlOz, flOzToMl } from "@lifeos/business-logic";
import { submitOnboarding } from "@/actions/onboarding";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input, Select } from "@/components/ui/field";
import { cn } from "@/lib/cn";

const STEPS = ["About you", "Body", "Targets", "Habits"] as const;
const FITNESS_GOALS = ["Lose weight", "Build strength", "Improve endurance", "Move more daily", "Sleep better", "Reduce stress", "Eat healthier"];
const STARTER_HABITS = ["Drink water on waking", "Morning stretch", "10-minute walk", "Read 10 pages", "Meditate 5 minutes", "No phone in bed", "Plan tomorrow"];

function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-[13px] transition-all",
        selected ? "border-accent bg-accent/10 text-accent" : "border-border bg-surface text-text-muted hover:text-text",
      )}
    >
      {selected ? <Check size={14} /> : null}
      {children}
    </button>
  );
}

export function OnboardingFlow({ defaultName }: { defaultName: string }) {
  const [step, setStep] = useState(0);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [name, setName] = useState(defaultName);
  const [dob, setDob] = useState("");
  const [units, setUnits] = useState<"metric" | "imperial">("metric");
  const [timezone, setTimezone] = useState("UTC");
  const [heightCm, setHeightCm] = useState("");
  const [heightFt, setHeightFt] = useState("");
  const [heightIn, setHeightIn] = useState("");
  const [weight, setWeight] = useState("");
  const [sleepHours, setSleepHours] = useState("8");
  const [water, setWater] = useState("2500");
  const [steps, setSteps] = useState("8000");
  const [exercise, setExercise] = useState("30");
  const [goals, setGoals] = useState<string[]>([]);
  const [habits, setHabits] = useState<string[]>([]);
  const [customHabit, setCustomHabit] = useState("");

  const timezones = useMemo(() => {
    try {
      return (Intl as unknown as { supportedValuesOf(k: string): string[] }).supportedValuesOf("timeZone");
    } catch {
      return ["UTC"];
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- detect the browser timezone after hydration
    setTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  }, []);

  const toggle = (list: string[], set: (v: string[]) => void, v: string) =>
    set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const num = (v: string) => (v.trim() === "" ? null : Number(v));

  function payload() {
    const h =
      units === "metric" ? num(heightCm) : heightFt || heightIn ? feetInchesToCm(Number(heightFt || 0), Number(heightIn || 0)) : null;
    const w = num(weight);
    const waterMl = units === "metric" ? Number(water) : flOzToMl(Number(water));
    return {
      displayName: name,
      dateOfBirth: dob || null,
      heightCm: h === null ? null : Math.round(h * 10) / 10,
      weightKg: w === null ? null : Math.round((units === "metric" ? w : lbToKg(w)) * 10) / 10,
      unitSystem: units,
      timezone,
      sleepTargetMinutes: Math.round(Number(sleepHours) * 60),
      waterTargetMl: Math.round(waterMl),
      stepTarget: num(steps),
      exerciseTargetMinutes: num(exercise),
      fitnessGoals: goals,
      starterHabits: habits,
    };
  }

  function finish() {
    setError(null);
    start(async () => {
      const res = await submitOnboarding(payload());
      if (res?.error) {
        setError(res.error);
        setErrors(res.fieldErrors ?? {});
        const first = Object.keys(res.fieldErrors ?? {})[0] ?? "";
        if (["displayName", "dateOfBirth", "timezone", "unitSystem"].includes(first)) setStep(0);
        else if (["heightCm", "weightKg"].includes(first)) setStep(1);
        else if (first) setStep(2);
      }
    });
  }

  const canNext = step !== 0 || name.trim().length > 0;

  return (
    <div className="lo-fade-in">
      <div className="mb-8 mt-4 text-center">
        <p className="text-caption font-medium uppercase tracking-[0.18em] text-accent">Welcome to LIFEOS</p>
        <h1 className="mt-2 text-headline font-semibold tracking-tight">Let&apos;s set up your system</h1>
        <p className="mt-2 text-sm text-text-muted">A minute now makes every number meaningful later. Only your name is required.</p>
      </div>

      <ol className="mb-6 grid grid-cols-4 gap-2" aria-label="Progress">
        {STEPS.map((s, i) => (
          <li key={s}>
            <div className={cn("h-1 rounded-full transition-colors", i <= step ? "bg-accent" : "bg-border")} />
            <p className={cn("mt-2 text-caption", i === step ? "text-text" : "text-text-subtle")}>{s}</p>
          </li>
        ))}
      </ol>

      <div className="lo-card space-y-5 p-6">
        <FormError message={error} />

        {step === 0 && (
          <>
            <Field label="Name" htmlFor="name" error={errors.displayName}>
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={80} />
            </Field>
            <Field label="Date of birth (optional)" htmlFor="dob" error={errors.dateOfBirth} hint="Helps future insights. Never required.">
              <Input id="dob" type="date" value={dob} onChange={(e) => setDob(e.target.value)} max={new Date().toISOString().slice(0, 10)} />
            </Field>
            <Field label="Units" htmlFor="units">
              <div className="grid grid-cols-2 gap-2" id="units">
                {(["metric", "imperial"] as const).map((u) => (
                  <Chip
                    key={u}
                    selected={units === u}
                    onClick={() => {
                      if (u === units) return;
                      setUnits(u);
                      const ml = units === "metric" ? Number(water) : flOzToMl(Number(water));
                      setWater(String(u === "metric" ? Math.round(ml / 50) * 50 : Math.round(mlToFlOz(ml))));
                    }}
                  >
                    {u === "metric" ? "Metric (kg, cm, ml)" : "Imperial (lb, ft, fl oz)"}
                  </Chip>
                ))}
              </div>
            </Field>
            <Field label="Timezone" htmlFor="tz" error={errors.timezone} hint="Detected from this device. Your days start and end here.">
              <Select id="tz" value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                {timezones.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz.replace(/_/g, " ")}
                  </option>
                ))}
              </Select>
            </Field>
          </>
        )}

        {step === 1 && (
          <>
            <p className="text-sm text-text-muted">Optional. Height and weight let LIFEOS show your BMI and weight trend. You can skip this.</p>
            {units === "metric" ? (
              <Field label="Height (cm)" htmlFor="h" error={errors.heightCm}>
                <Input id="h" inputMode="decimal" type="number" min={50} max={272} value={heightCm} onChange={(e) => setHeightCm(e.target.value)} />
              </Field>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Height (ft)" htmlFor="hft" error={errors.heightCm}>
                  <Input id="hft" type="number" min={1} max={8} value={heightFt} onChange={(e) => setHeightFt(e.target.value)} />
                </Field>
                <Field label="(in)" htmlFor="hin">
                  <Input id="hin" type="number" min={0} max={11} value={heightIn} onChange={(e) => setHeightIn(e.target.value)} />
                </Field>
              </div>
            )}
            <Field label={`Current weight (${units === "metric" ? "kg" : "lb"})`} htmlFor="w" error={errors.weightKg}>
              <Input id="w" inputMode="decimal" type="number" step="0.1" value={weight} onChange={(e) => setWeight(e.target.value)} />
            </Field>
          </>
        )}

        {step === 2 && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Sleep target (hours)" htmlFor="sleep" error={errors.sleepTargetMinutes}>
                <Input id="sleep" type="number" step="0.5" min={3} max={15} value={sleepHours} onChange={(e) => setSleepHours(e.target.value)} />
              </Field>
              <Field label={`Water per day (${units === "metric" ? "ml" : "fl oz"})`} htmlFor="water" error={errors.waterTargetMl}>
                <Input
                  id="water"
                  type="number"
                  step={units === "metric" ? 250 : 8}
                  value={water}
                  onChange={(e) => setWater(e.target.value)}
                />
              </Field>
              <Field label="Daily steps (optional)" htmlFor="steps" error={errors.stepTarget}>
                <Input id="steps" type="number" step={500} value={steps} onChange={(e) => setSteps(e.target.value)} />
              </Field>
              <Field label="Exercise minutes (optional)" htmlFor="ex" error={errors.exerciseTargetMinutes}>
                <Input id="ex" type="number" step={5} value={exercise} onChange={(e) => setExercise(e.target.value)} />
              </Field>
            </div>
            <Field label="Fitness goals" htmlFor="goals">
              <div className="flex flex-wrap gap-2" id="goals">
                {FITNESS_GOALS.map((g) => (
                  <Chip key={g} selected={goals.includes(g)} onClick={() => toggle(goals, setGoals, g)}>
                    {g}
                  </Chip>
                ))}
              </div>
            </Field>
          </>
        )}

        {step === 3 && (
          <>
            <p className="text-sm text-text-muted">Pick a few small habits to start with. You can edit, schedule and add more anytime.</p>
            <div className="flex flex-wrap gap-2">
              {[...STARTER_HABITS, ...habits.filter((h) => !STARTER_HABITS.includes(h))].map((h) => (
                <Chip key={h} selected={habits.includes(h)} onClick={() => toggle(habits, setHabits, h)}>
                  {h}
                </Chip>
              ))}
            </div>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const v = customHabit.trim();
                if (v && !habits.includes(v)) setHabits([...habits, v]);
                setCustomHabit("");
              }}
            >
              <Input placeholder="Add your own habit" value={customHabit} onChange={(e) => setCustomHabit(e.target.value)} maxLength={120} aria-label="Custom habit" />
              <Button type="submit" variant="secondary" disabled={!customHabit.trim()}>
                Add
              </Button>
            </form>
          </>
        )}

        <div className="flex items-center justify-between pt-2">
          <Button type="button" variant="ghost" onClick={() => setStep((s) => s - 1)} disabled={step === 0 || pending}>
            <ArrowLeft size={16} /> Back
          </Button>
          {step < STEPS.length - 1 ? (
            <Button type="button" onClick={() => setStep((s) => s + 1)} disabled={!canNext}>
              Continue <ArrowRight size={16} />
            </Button>
          ) : (
            <Button type="button" onClick={finish} loading={pending}>
              Open my dashboard
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
