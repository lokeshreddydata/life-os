"use client";
import { useActionState, useState, useTransition } from "react";
import { Droplets, Footprints, Moon, Scale, Smile, Undo2 } from "lucide-react";
import {
  addWaterAction,
  logExerciseAction,
  logMoodAction,
  logSleepAction,
  logStepsAction,
  logWeightAction,
  undoWaterAction,
} from "@/actions/tracking";
import { initialActionState, type ActionState } from "@/actions/types";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Field, FormError, Input, Select } from "@/components/ui/field";
import { cn } from "@/lib/cn";

type Units = "metric" | "imperial";
const TABS = [
  { key: "water", label: "Water", icon: Droplets },
  { key: "weight", label: "Weight", icon: Scale },
  { key: "sleep", label: "Sleep", icon: Moon },
  { key: "activity", label: "Activity", icon: Footprints },
  { key: "mood", label: "Mood", icon: Smile },
] as const;

function Saved({ state }: { state: ActionState }) {
  if (state.error) return <FormError message={state.error} />;
  if (state.ok) return <p className="text-[12.5px] text-success" role="status">Saved.</p>;
  return null;
}

function WaterForm({ units }: { units: Units }) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionState>({});
  const amounts = units === "metric" ? [250, 500, 750] : [8, 16, 24];
  const suffix = units === "metric" ? "ml" : "fl oz";
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        {amounts.map((a) => (
          <Button key={a} variant="secondary" disabled={pending} onClick={() => start(async () => setState(await addWaterAction(a)))}>
            +{a} {suffix}
          </Button>
        ))}
      </div>
      <div className="flex items-center justify-between">
        <Saved state={state} />
        <Button variant="ghost" size="sm" disabled={pending} onClick={() => start(async () => setState(await undoWaterAction()))}>
          <Undo2 size={14} /> Undo last
        </Button>
      </div>
    </div>
  );
}

function WeightForm({ units }: { units: Units }) {
  const [state, action, pending] = useActionState(logWeightAction, initialActionState);
  return (
    <form action={action} className="space-y-3">
      <Field label={`Weight (${units === "metric" ? "kg" : "lb"})`} htmlFor="weight" error={state.fieldErrors?.weight} hint="Adds a new measurement. History is never overwritten.">
        <Input id="weight" name="weight" type="number" step="0.1" inputMode="decimal" required />
      </Field>
      <div className="flex items-center justify-between">
        <Saved state={state} />
        <Button type="submit" loading={pending}>Save weight</Button>
      </div>
    </form>
  );
}

function SleepForm() {
  const [state, action, pending] = useActionState(logSleepAction, initialActionState);
  return (
    <form action={action} className="space-y-3">
      <div className="grid grid-cols-3 gap-3">
        <Field label="Bedtime" htmlFor="bedtime" error={state.fieldErrors?.bedtime}>
          <Input id="bedtime" name="bedtime" type="time" defaultValue="23:00" required />
        </Field>
        <Field label="Woke up" htmlFor="wakeTime" error={state.fieldErrors?.wakeTime}>
          <Input id="wakeTime" name="wakeTime" type="time" defaultValue="07:00" required />
        </Field>
        <Field label="Quality" htmlFor="quality">
          <Select id="quality" name="quality" defaultValue="">
            <option value="">—</option>
            {[5, 4, 3, 2, 1].map((q) => (
              <option key={q} value={q}>
                {q} / 5
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <p className="text-caption text-text-subtle">For last night. Times that cross midnight are handled automatically.</p>
      <div className="flex items-center justify-between">
        <Saved state={state} />
        <Button type="submit" loading={pending}>Save sleep</Button>
      </div>
    </form>
  );
}

function ActivityForms() {
  const [steps, stepsAction, stepsPending] = useActionState(logStepsAction, initialActionState);
  const [ex, exAction, exPending] = useActionState(logExerciseAction, initialActionState);
  return (
    <div className="space-y-5">
      <form action={stepsAction} className="flex items-end gap-2">
        <Field label="Steps so far today" htmlFor="steps" error={steps.fieldErrors?.steps} className="flex-1">
          <Input id="steps" name="steps" type="number" min={0} inputMode="numeric" required />
        </Field>
        <Button type="submit" variant="secondary" loading={stepsPending}>Save</Button>
      </form>
      <Saved state={steps} />
      <form action={exAction} className="grid grid-cols-[1fr_96px_auto] items-end gap-2">
        <Field label="Exercise" htmlFor="workoutType" error={ex.fieldErrors?.workoutType}>
          <Input id="workoutType" name="workoutType" placeholder="Walk, run, gym…" maxLength={60} />
        </Field>
        <Field label="Minutes" htmlFor="durationMinutes" error={ex.fieldErrors?.durationMinutes}>
          <Input id="durationMinutes" name="durationMinutes" type="number" min={1} max={1440} required />
        </Field>
        <Button type="submit" variant="secondary" loading={exPending}>Add</Button>
      </form>
      <Saved state={ex} />
    </div>
  );
}

const MOODS = [
  { v: 1, e: "😞", l: "Very low" },
  { v: 2, e: "😕", l: "Low" },
  { v: 3, e: "😐", l: "Okay" },
  { v: 4, e: "🙂", l: "Good" },
  { v: 5, e: "😄", l: "Great" },
];

function Scale5({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number) => void }) {
  return (
    <div>
      <p className="mb-1.5 text-[13px] font-medium text-text-muted">{label}</p>
      <div className="grid grid-cols-5 gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            aria-pressed={value === n}
            className={cn("h-8 rounded-lg text-[13px] transition-colors", value === n ? "bg-accent text-accent-fg" : "bg-surface-2 text-text-muted hover:text-text")}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

function MoodForm({ current }: { current: { mood: number; stress: number | null; energy: number | null } | null }) {
  const [mood, setMood] = useState<number | null>(current?.mood ?? null);
  const [energy, setEnergy] = useState<number | null>(current?.energy ?? null);
  const [stress, setStress] = useState<number | null>(current?.stress ?? null);
  const [state, setState] = useState<ActionState>({});
  const [pending, start] = useTransition();
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label="Mood">
        {MOODS.map((m) => (
          <button
            key={m.v}
            type="button"
            role="radio"
            aria-checked={mood === m.v}
            onClick={() => setMood(m.v)}
            className={cn(
              "flex flex-col items-center gap-1 rounded-xl border py-2.5 text-[11px] transition-all",
              mood === m.v ? "border-mental bg-mental/10 text-text" : "border-border text-text-muted hover:text-text",
            )}
          >
            <span className="text-xl" aria-hidden>
              {m.e}
            </span>
            {m.l}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Scale5 label="Energy" value={energy} onChange={setEnergy} />
        <Scale5 label="Stress" value={stress} onChange={setStress} />
      </div>
      <div className="flex items-center justify-between">
        <Saved state={state} />
        <Button disabled={!mood} loading={pending} onClick={() => start(async () => setState(await logMoodAction({ mood: mood!, energy, stress })))}>
          {current ? "Update check-in" : "Save check-in"}
        </Button>
      </div>
    </div>
  );
}

export function QuickLog({ units, mood }: { units: Units; mood: { mood: number; stress: number | null; energy: number | null } | null }) {
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("water");
  return (
    <Card>
      <CardHeader title="Quick log" subtitle="Everything here saves to your history." />
      <div className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-surface-2 p-1" role="tablist">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={cn(
                "flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium transition-all",
                tab === t.key ? "bg-surface text-text shadow-sm" : "text-text-muted hover:text-text",
              )}
            >
              <Icon size={14} />
              {t.label}
            </button>
          );
        })}
      </div>
      <div role="tabpanel">
        {tab === "water" && <WaterForm units={units} />}
        {tab === "weight" && <WeightForm units={units} />}
        {tab === "sleep" && <SleepForm />}
        {tab === "activity" && <ActivityForms />}
        {tab === "mood" && <MoodForm current={mood} />}
      </div>
    </Card>
  );
}
