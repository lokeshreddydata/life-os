"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import {
  addWaterEntryAction,
  logMoodEntryAction,
  logSleepEntryAction,
  logWeightEntryAction,
} from "@/actions/health";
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
