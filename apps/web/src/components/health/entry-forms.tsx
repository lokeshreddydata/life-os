"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import {
  addWaterEntryAction,
  logBloodPressureAction,
  logBodyMeasurementAction,
  logHeartRateAction,
  logMoodEntryAction,
  logSleepEntryAction,
  logStepsEntryAction,
  logWeightEntryAction,
  logWorkoutEntryAction,
} from "@/actions/health";
import { BODY_MEASUREMENT_LABELS, BODY_MEASUREMENTS, bloodPressureAlert, restingHeartRateAlert, type VitalsAlert } from "@lifeos/business-logic";
import { initialActionState, type ActionState } from "@/actions/types";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/field";
import { cn } from "@/lib/cn";

type Units = "metric" | "imperial";

function Saved({ state, text = "Saved." }: { state: ActionState; text?: string }) {
  if (state.error) return <FormError message={state.error} />;
  if (state.ok) return <p className="text-[12.5px] text-success" role="status">{text}</p>;
  return <span />;
}

/** Resets a form after a successful save, keeping the chosen date. */
function useResetOnSave(state: ActionState) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!state.ok || !ref.current) return;
    const date = (ref.current.elements.namedItem("date") as HTMLInputElement | null)?.value;
    ref.current.reset();
    const el = ref.current.elements.namedItem("date") as HTMLInputElement | null;
    if (el && date) el.value = date;
  }, [state]);
  return ref;
}

function DateField({ today, label = "Date", error }: { today: string; label?: string; error?: string }) {
  return (
    <Field label={label} htmlFor="date" error={error}>
      <Input id="date" name="date" type="date" defaultValue={today} max={today} required />
    </Field>
  );
}

export function WeightEntryForm({ units, today }: { units: Units; today: string }) {
  const [state, action, pending] = useActionState(logWeightEntryAction, initialActionState);
  const ref = useResetOnSave(state);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label={`Weight (${units === "metric" ? "kg" : "lb"})`} htmlFor="weight" error={state.fieldErrors?.weight}>
          <Input id="weight" name="weight" type="number" step="0.1" min={0} inputMode="decimal" required />
        </Field>
        <DateField today={today} error={state.fieldErrors?.date} />
      </div>
      <p className="text-caption text-text-subtle">Each entry is added to your history. Earlier measurements are never overwritten.</p>
      <div className="flex items-center justify-between">
        <Saved state={state} text="Weight saved." />
        <Button type="submit" loading={pending}>Add weight</Button>
      </div>
    </form>
  );
}

export function SleepEntryForm({ today }: { today: string }) {
  const [state, action, pending] = useActionState(logSleepEntryAction, initialActionState);
  const ref = useResetOnSave(state);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <DateField today={today} label="Morning of" error={state.fieldErrors?.date} />
        <Field label="Bedtime" htmlFor="bedtime" error={state.fieldErrors?.bedtime}>
          <Input id="bedtime" name="bedtime" type="time" defaultValue="23:00" required />
        </Field>
        <Field label="Woke up" htmlFor="wakeTime" error={state.fieldErrors?.wakeTime}>
          <Input id="wakeTime" name="wakeTime" type="time" defaultValue="07:00" required />
        </Field>
        <Field label="Quality" htmlFor="quality">
          <Select id="quality" name="quality" defaultValue="">
            <option value="">Not rated</option>
            {[5, 4, 3, 2, 1].map((q) => (
              <option key={q} value={q}>{q} / 5</option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Notes (optional)" htmlFor="sleep-notes">
        <Input id="sleep-notes" name="notes" maxLength={1000} placeholder="Woke up once, late coffee…" />
      </Field>
      <p className="text-caption text-text-subtle">Pick the morning you woke up. Bedtimes before midnight are placed on the night before.</p>
      <div className="flex items-center justify-between">
        <Saved state={state} text="Sleep saved." />
        <Button type="submit" loading={pending}>Add sleep</Button>
      </div>
    </form>
  );
}

export function WaterEntryForm({ units, today }: { units: Units; today: string }) {
  const [state, action, pending] = useActionState(addWaterEntryAction, initialActionState);
  const ref = useResetOnSave(state);
  const presets = units === "metric" ? [250, 500, 750] : [8, 16, 24];
  const suffix = units === "metric" ? "ml" : "fl oz";
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        {presets.map((a) => (
          <form key={a} action={action}>
            <input type="hidden" name="amount" value={a} />
            <Button type="submit" variant="secondary" className="w-full" disabled={pending}>+{a} {suffix}</Button>
          </form>
        ))}
      </div>
      <form ref={ref} action={action} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
        <Field label={`Amount (${suffix})`} htmlFor="amount" error={state.fieldErrors?.amount}>
          <Input id="amount" name="amount" type="number" min={1} inputMode="numeric" required />
        </Field>
        <DateField today={today} error={state.fieldErrors?.date} />
        <Button type="submit" variant="secondary" loading={pending}>Add</Button>
      </form>
      <Saved state={state} text="Water added." />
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

function ScalePicker({ name, label, low, high, required }: { name: string; label: string; low: string; high: string; required?: boolean }) {
  const [value, setValue] = useState<number | null>(null);
  return (
    <fieldset>
      <legend className="mb-1.5 text-[13px] font-medium text-text-muted">{label}</legend>
      <input type="hidden" name={name} value={value ?? ""} required={required} />
      <div className="grid grid-cols-5 gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setValue(value === n && !required ? null : n)}
            aria-pressed={value === n}
            aria-label={`${label} ${n} of 5`}
            className={cn("h-9 rounded-lg text-[13px] transition-colors", value === n ? "bg-accent text-accent-fg" : "bg-surface-2 text-text-muted hover:text-text")}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-text-subtle"><span>{low}</span><span>{high}</span></div>
    </fieldset>
  );
}

export function MoodEntryForm({ today }: { today: string }) {
  const [mood, setMood] = useState<number | null>(null);
  const [key, setKey] = useState(0);
  const [state, action, pending] = useActionState(async (prev: ActionState, form: FormData) => {
    const result = await logMoodEntryAction(prev, form);
    if (result.ok) {
      setMood(null);
      setKey((k) => k + 1);
    }
    return result;
  }, initialActionState);
  return (
    <form key={key} action={action} className="space-y-4">
      <fieldset>
        <legend className="mb-1.5 text-[13px] font-medium text-text-muted">How are you feeling?</legend>
        <input type="hidden" name="mood" value={mood ?? ""} />
        <div className="grid grid-cols-5 gap-1.5">
          {MOODS.map((m) => (
            <button
              key={m.v}
              type="button"
              onClick={() => setMood(m.v)}
              aria-pressed={mood === m.v}
              className={cn(
                "flex flex-col items-center gap-0.5 rounded-xl py-2 text-[11px] transition-colors",
                mood === m.v ? "bg-accent/15 text-text ring-2 ring-accent" : "bg-surface-2 text-text-muted hover:text-text",
              )}
            >
              <span className="text-[22px] leading-none" aria-hidden>{m.e}</span>
              {m.l}
            </button>
          ))}
        </div>
        {state.fieldErrors?.mood ? <p className="mt-1 text-caption text-danger" role="alert">{state.fieldErrors.mood}</p> : null}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <ScalePicker name="energy" label="Energy" low="Drained" high="Energised" />
        <ScalePicker name="stress" label="Stress" low="Calm" high="Very stressed" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Meditation (min)" htmlFor="meditationMinutes" error={state.fieldErrors?.meditationMinutes}>
          <Input id="meditationMinutes" name="meditationMinutes" type="number" min={0} max={1440} inputMode="numeric" />
        </Field>
        <DateField today={today} error={state.fieldErrors?.date} />
      </div>
      <Field label="Note (optional, stays private)" htmlFor="mood-notes">
        <Textarea id="mood-notes" name="notes" maxLength={1000} className="min-h-16" />
      </Field>
      <p className="text-caption text-text-subtle">One check-in per day. Checking in again for the same day updates it.</p>
      <div className="flex items-center justify-between">
        <Saved state={state} text="Check-in saved." />
        <Button type="submit" loading={pending} disabled={mood === null}>Save check-in</Button>
      </div>
    </form>
  );
}

export function VitalsAlertNote({ alert }: { alert: VitalsAlert | null }) {
  if (!alert) return null;
  return (
    <div
      role="alert"
      className={cn(
        "rounded-xl border px-3.5 py-2.5 text-[13px]",
        alert.level === "urgent" ? "border-danger/30 bg-danger/10 text-danger" : "border-warning/30 bg-warning/10 text-text",
      )}
    >
      {alert.message}
    </div>
  );
}

export function StepsEntryForm({ today }: { today: string }) {
  const [state, action, pending] = useActionState(logStepsEntryAction, initialActionState);
  const ref = useResetOnSave(state);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Steps for the day" htmlFor="steps" error={state.fieldErrors?.steps}>
          <Input id="steps" name="steps" type="number" min={0} inputMode="numeric" required />
        </Field>
        <DateField today={today} error={state.fieldErrors?.date} />
      </div>
      <p className="text-caption text-text-subtle">Log your count so far; the highest count of each day is used.</p>
      <div className="flex items-center justify-between">
        <Saved state={state} text="Steps saved." />
        <Button type="submit" loading={pending}>Save steps</Button>
      </div>
    </form>
  );
}

export function WorkoutEntryForm({ today }: { today: string }) {
  const [state, action, pending] = useActionState(logWorkoutEntryAction, initialActionState);
  const ref = useResetOnSave(state);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Workout" htmlFor="workoutType" error={state.fieldErrors?.workoutType}>
          <Input id="workoutType" name="workoutType" placeholder="Walk, run, gym…" maxLength={60} />
        </Field>
        <Field label="Minutes" htmlFor="durationMinutes" error={state.fieldErrors?.durationMinutes}>
          <Input id="durationMinutes" name="durationMinutes" type="number" min={1} max={1440} inputMode="numeric" required />
        </Field>
        <Field label="Intensity" htmlFor="intensity">
          <Select id="intensity" name="intensity" defaultValue="">
            <option value="">Not set</option>
            <option value="low">Low</option>
            <option value="moderate">Moderate</option>
            <option value="high">High</option>
          </Select>
        </Field>
        <DateField today={today} error={state.fieldErrors?.date} />
      </div>
      <div className="flex items-center justify-between">
        <Saved state={state} text="Workout saved." />
        <Button type="submit" loading={pending}>Add workout</Button>
      </div>
    </form>
  );
}

export function HeartRateForm({ today }: { today: string }) {
  const [alert, setAlert] = useState<VitalsAlert | null>(null);
  const [state, action, pending] = useActionState(async (prev: ActionState, form: FormData) => {
    const result = await logHeartRateAction(prev, form);
    setAlert(result.ok ? restingHeartRateAlert(Number(form.get("bpm"))) : null);
    return result;
  }, initialActionState);
  const ref = useResetOnSave(state);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Resting heart rate (bpm)" htmlFor="bpm" error={state.fieldErrors?.bpm}>
          <Input id="bpm" name="bpm" type="number" min={20} max={250} inputMode="numeric" required />
        </Field>
        <DateField today={today} error={state.fieldErrors?.date} />
      </div>
      <p className="text-caption text-text-subtle">Best measured sitting quietly, for example in the morning before getting up.</p>
      <VitalsAlertNote alert={alert} />
      <div className="flex items-center justify-between">
        <Saved state={state} text="Heart rate saved." />
        <Button type="submit" loading={pending}>Add reading</Button>
      </div>
    </form>
  );
}

export function BloodPressureForm({ today }: { today: string }) {
  const [alert, setAlert] = useState<VitalsAlert | null>(null);
  const [state, action, pending] = useActionState(async (prev: ActionState, form: FormData) => {
    const result = await logBloodPressureAction(prev, form);
    setAlert(result.ok ? bloodPressureAlert(Number(form.get("systolic")), Number(form.get("diastolic"))) : null);
    return result;
  }, initialActionState);
  const ref = useResetOnSave(state);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <div className="grid grid-cols-3 gap-3">
        <Field label="Systolic (top)" htmlFor="systolic" error={state.fieldErrors?.systolic}>
          <Input id="systolic" name="systolic" type="number" min={50} max={300} inputMode="numeric" required />
        </Field>
        <Field label="Diastolic (bottom)" htmlFor="diastolic" error={state.fieldErrors?.diastolic}>
          <Input id="diastolic" name="diastolic" type="number" min={20} max={200} inputMode="numeric" required />
        </Field>
        <Field label="Pulse (optional)" htmlFor="pulse">
          <Input id="pulse" name="pulse" type="number" min={20} max={250} inputMode="numeric" />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <DateField today={today} error={state.fieldErrors?.date} />
      </div>
      <VitalsAlertNote alert={alert} />
      <div className="flex items-center justify-between">
        <Saved state={state} text="Blood pressure saved." />
        <Button type="submit" loading={pending}>Add reading</Button>
      </div>
    </form>
  );
}

export function BodyMeasurementForm({ units, today, initialType = "waist_cm" }: { units: Units; today: string; initialType?: string }) {
  const [state, action, pending] = useActionState(logBodyMeasurementAction, initialActionState);
  const [type, setType] = useState(initialType);
  const ref = useResetOnSave(state);
  const unit = type === "body_fat_pct" ? "%" : units === "metric" ? "cm" : "in";
  return (
    <form ref={ref} action={action} className="space-y-3">
      <div className="grid grid-cols-3 gap-3">
        <Field label="Measurement" htmlFor="type">
          <Select id="type" name="type" value={type} onChange={(e) => setType(e.target.value)}>
            {BODY_MEASUREMENTS.map((t) => (
              <option key={t} value={t}>{BODY_MEASUREMENT_LABELS[t]}</option>
            ))}
          </Select>
        </Field>
        <Field label={`Value (${unit})`} htmlFor="value" error={state.fieldErrors?.value}>
          <Input id="value" name="value" type="number" step="0.1" min={0} inputMode="decimal" required />
        </Field>
        <DateField today={today} error={state.fieldErrors?.date} />
      </div>
      <p className="text-caption text-text-subtle">Measure at the same spot and time of day for comparable numbers. Every entry is kept.</p>
      <div className="flex items-center justify-between">
        <Saved state={state} text="Measurement saved." />
        <Button type="submit" loading={pending}>Add measurement</Button>
      </div>
    </form>
  );
}
