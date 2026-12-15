"use client";
import { useActionState, useRef, useState, useTransition } from "react";
import {
  addMealAction,
  createGoalAction,
  createTrackerAction,
  logDisciplineAction,
  saveJournalAction,
  updateGoalAction,
} from "@/actions/lifestyle";
import { initialActionState, type ActionState } from "@/actions/types";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/field";
import { cn } from "@/lib/cn";

function Saved({ state, text }: { state: ActionState; text: string }) {
  if (state.error) return <FormError message={state.error} />;
  if (state.ok) return <p className="text-[12.5px] text-success" role="status">{text}</p>;
  return <span />;
}

/** Wraps a form action so the form resets after a successful save. */
function useResettingAction(action: (s: ActionState, f: FormData) => Promise<ActionState>, onSaved?: () => void) {
  const ref = useRef<HTMLFormElement>(null);
  const [state, run, pending] = useActionState(async (prev: ActionState, form: FormData) => {
    const result = await action(prev, form);
    if (result.ok) {
      ref.current?.reset();
      onSaved?.();
    }
    return result;
  }, initialActionState);
  return { ref, state, run, pending };
}

/* ------------------------------------------------------------ nutrition */

export function MealForm({ today }: { today: string }) {
  const { ref, state, run, pending } = useResettingAction(addMealAction);
  return (
    <form ref={ref} action={run} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Meal" htmlFor="mealType">
          <Select id="mealType" name="mealType" defaultValue="lunch">
            <option value="breakfast">Breakfast</option>
            <option value="lunch">Lunch</option>
            <option value="dinner">Dinner</option>
            <option value="snack">Snack</option>
          </Select>
        </Field>
        <Field label="Date" htmlFor="meal-date" error={state.fieldErrors?.date}>
          <Input id="meal-date" name="date" type="date" defaultValue={today} max={today} required />
        </Field>
      </div>
      <Field label="What did you eat?" htmlFor="description" error={state.fieldErrors?.description}>
        <Input id="description" name="description" maxLength={500} placeholder="Rice, dal and salad" required />
      </Field>
      <div className="grid grid-cols-4 gap-2">
        <Field label="kcal" htmlFor="calories" error={state.fieldErrors?.calories}>
          <Input id="calories" name="calories" type="number" min={0} inputMode="numeric" />
        </Field>
        <Field label="Protein g" htmlFor="protein" error={state.fieldErrors?.protein || undefined}>
          <Input id="protein" name="protein" type="number" min={0} step="0.1" inputMode="decimal" />
        </Field>
        <Field label="Carbs g" htmlFor="carbs" error={state.fieldErrors?.carbs || undefined}>
          <Input id="carbs" name="carbs" type="number" min={0} step="0.1" inputMode="decimal" />
        </Field>
        <Field label="Fat g" htmlFor="fat" error={state.fieldErrors?.fat || undefined}>
          <Input id="fat" name="fat" type="number" min={0} step="0.1" inputMode="decimal" />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-[13px] text-text-muted">
        <input type="checkbox" name="exact" className="h-4 w-4 accent-[var(--color-accent)]" /> Numbers are from a label or app (not an estimate)
      </label>
      <p className="text-caption text-text-subtle">Numbers are optional. Leave them blank if you don&apos;t know; they won&apos;t be counted as zero.</p>
      <div className="flex items-center justify-between">
        <Saved state={state} text="Meal saved." />
        <Button type="submit" loading={pending}>Add meal</Button>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------ discipline */

export function TrackerForm({ today, onDone }: { today: string; onDone?: () => void }) {
  const [mode, setMode] = useState("reduce");
  const { ref, state, run, pending } = useResettingAction(createTrackerAction, onDone);
  return (
    <form ref={ref} action={run} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Name" htmlFor="tracker-name" error={state.fieldErrors?.name}>
          <Input id="tracker-name" name="name" maxLength={80} placeholder="Social media, alcohol…" required />
        </Field>
        <Field label="Category" htmlFor="category">
          <Select id="category" name="category" defaultValue="screen_time">
            <option value="screen_time">Screen time</option>
            <option value="alcohol">Alcohol</option>
            <option value="smoking">Smoking</option>
            <option value="cannabis">Cannabis</option>
            <option value="unwanted_habit">Unwanted habit</option>
            <option value="personal_challenge">Personal challenge</option>
            <option value="other">Other</option>
          </Select>
        </Field>
      </div>
      <fieldset>
        <legend className="mb-1.5 text-[13px] font-medium text-text-muted">Goal</legend>
        <div className="grid grid-cols-3 gap-2">
          {[
            { v: "reduce", l: "Cut down", d: "Stay under a daily limit" },
            { v: "abstain", l: "Stop", d: "Count days without it" },
            { v: "track", l: "Just track", d: "No target" },
          ].map((o) => (
            <label key={o.v} className={cn("cursor-pointer rounded-xl border p-2.5 text-[13px]", mode === o.v ? "border-accent bg-accent/8" : "border-border")}>
              <input type="radio" name="goalMode" value={o.v} checked={mode === o.v} onChange={() => setMode(o.v)} className="sr-only" />
              <span className="block font-medium">{o.l}</span>
              <span className="block text-caption text-text-muted">{o.d}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Unit" htmlFor="unit">
          <Input id="unit" name="unit" defaultValue="times" maxLength={30} />
        </Field>
        {mode === "reduce" ? (
          <Field label="Daily limit" htmlFor="dailyLimit" error={state.fieldErrors?.dailyLimit}>
            <Input id="dailyLimit" name="dailyLimit" type="number" min={0} step="0.5" required />
          </Field>
        ) : (
          <span />
        )}
        <Field label="Starting" htmlFor="startedOn" error={state.fieldErrors?.startedOn}>
          <Input id="startedOn" name="startedOn" type="date" defaultValue={today} max={today} />
        </Field>
      </div>
      <div className="flex items-center justify-between">
        <Saved state={state} text="Tracker created." />
        <Button type="submit" loading={pending}>Create tracker</Button>
      </div>
    </form>
  );
}

export function DisciplineLogForm({ trackerId, unit, mode, today }: { trackerId: string; unit: string; mode: string; today: string }) {
  const { ref, state, run, pending } = useResettingAction(logDisciplineAction);
  return (
    <form ref={ref} action={run} className="space-y-2">
      <input type="hidden" name="trackerId" value={trackerId} />
      <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
        <Field label={mode === "abstain" ? `Amount (${unit}), 0 for none` : `Amount (${unit})`} htmlFor={`q-${trackerId}`} error={state.fieldErrors?.quantity}>
          <Input id={`q-${trackerId}`} name="quantity" type="number" min={0} step="0.5" defaultValue={mode === "abstain" ? 0 : undefined} required />
        </Field>
        <Field label="Date" htmlFor={`d-${trackerId}`} error={state.fieldErrors?.date}>
          <Input id={`d-${trackerId}`} name="date" type="date" defaultValue={today} max={today} />
        </Field>
        <Button type="submit" variant="secondary" loading={pending}>Log</Button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-[13px] text-text-muted">
          <input type="checkbox" name="isRelapse" className="h-4 w-4" /> Mark as a setback
        </label>
        <Input name="note" maxLength={1000} placeholder="What was going on? (optional, private)" className="h-9 flex-1 text-[13px]" aria-label="Context note" />
      </div>
      <Saved state={state} text="Logged." />
    </form>
  );
}

/* ------------------------------------------------------------ goals */

export function GoalForm({ habits }: { habits: { id: string; name: string }[] }) {
  const { ref, state, run, pending } = useResettingAction(createGoalAction);
  return (
    <form ref={ref} action={run} className="space-y-3">
      <Field label="Goal" htmlFor="goal-title" error={state.fieldErrors?.title}>
        <Input id="goal-title" name="title" maxLength={160} placeholder="Run a 5K" required />
      </Field>
      <Field label="Why it matters (optional)" htmlFor="goal-desc">
        <Textarea id="goal-desc" name="description" maxLength={2000} className="min-h-16" />
      </Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Timeframe" htmlFor="timeframe">
          <Select id="timeframe" name="timeframe" defaultValue="monthly">
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
            <option value="long_term">Long term</option>
          </Select>
        </Field>
        <Field label="Priority" htmlFor="priority">
          <Select id="priority" name="priority" defaultValue="medium">
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </Select>
        </Field>
        <Field label="Target date" htmlFor="targetDate" error={state.fieldErrors?.targetDate}>
          <Input id="targetDate" name="targetDate" type="date" />
        </Field>
      </div>
      {habits.length ? (
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium text-text-muted">Link habits that build towards it</legend>
          <div className="flex flex-wrap gap-2">
            {habits.map((h) => (
              <label key={h.id} className="flex cursor-pointer items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-[13px] has-[:checked]:border-accent has-[:checked]:bg-accent/10">
                <input type="checkbox" name="habitIds" value={h.id} className="h-3.5 w-3.5" /> {h.name}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      <div className="flex items-center justify-between">
        <Saved state={state} text="Goal created." />
        <Button type="submit" loading={pending}>Create goal</Button>
      </div>
    </form>
  );
}

export function GoalProgress({ id, value, suggested }: { id: string; value: number; suggested: number | null }) {
  const [v, setV] = useState(value);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const save = (n: number) =>
    start(async () => {
      const r = await updateGoalAction(id, { progressPct: n });
      setError(r.error ?? null);
    });
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-3">
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={v}
          onChange={(e) => setV(Number(e.target.value))}
          onMouseUp={() => save(v)}
          onTouchEnd={() => save(v)}
          onKeyUp={() => save(v)}
          aria-label="Goal progress"
          className="flex-1 accent-[var(--color-accent)]"
        />
        <span className="w-11 text-right text-[13px] font-semibold tabular-nums">{v}%</span>
      </div>
      {suggested !== null && suggested !== v ? (
        <button type="button" disabled={pending} onClick={() => { setV(suggested); save(suggested); }} className="text-caption text-accent hover:underline">
          Use {suggested}% from linked habits and tasks
        </button>
      ) : null}
      {error ? <p className="text-caption text-danger">{error}</p> : null}
    </div>
  );
}

export function GoalStatusButtons({ id, status }: { id: string; status: string }) {
  const [pending, start] = useTransition();
  const set = (s: "active" | "completed" | "paused" | "abandoned") => start(async () => void (await updateGoalAction(id, { status: s })));
  const options: { s: "active" | "completed" | "paused" | "abandoned"; l: string }[] =
    status === "active"
      ? [
          { s: "completed", l: "Mark complete" },
          { s: "paused", l: "Pause" },
          { s: "abandoned", l: "Let go" },
        ]
      : [{ s: "active", l: status === "completed" ? "Reopen" : "Resume" }];
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <Button key={o.s} size="sm" variant={o.s === "completed" ? "primary" : "secondary"} disabled={pending} onClick={() => set(o.s)}>
          {o.l}
        </Button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------ journal */

export function JournalForm({
  today,
  entry,
  onDone,
}: {
  today: string;
  entry?: { id: string; kind: string; entry_date: string; title: string | null; body: string; mood: number | null };
  onDone?: () => void;
}) {
  const [kind, setKind] = useState(entry?.kind ?? "journal");
  const { ref, state, run, pending } = useResettingAction(saveJournalAction, onDone);
  const lines = entry?.kind === "gratitude" ? entry.body.split("\n") : [];
  return (
    <form ref={ref} action={run} className="space-y-3">
      {entry ? <input type="hidden" name="id" value={entry.id} /> : null}
      <input type="hidden" name="kind" value={kind} />
      <div className="inline-flex rounded-xl border border-border bg-surface p-1">
        {[
          { v: "journal", l: "Journal" },
          { v: "gratitude", l: "Gratitude" },
        ].map((k) => (
          <button
            key={k.v}
            type="button"
            onClick={() => setKind(k.v)}
            aria-pressed={kind === k.v}
            className={cn("rounded-lg px-3 py-1.5 text-[13px] font-medium", kind === k.v ? "bg-accent text-accent-fg" : "text-text-muted hover:text-text")}
          >
            {k.l}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date" htmlFor="j-date" error={state.fieldErrors?.date}>
          <Input id="j-date" name="date" type="date" defaultValue={entry?.entry_date ?? today} max={today} />
        </Field>
        <Field label="Mood (optional)" htmlFor="j-mood">
          <Select id="j-mood" name="mood" defaultValue={entry?.mood ? String(entry.mood) : ""}>
            <option value="">Not set</option>
            <option value="5">Great</option>
            <option value="4">Good</option>
            <option value="3">Okay</option>
            <option value="2">Low</option>
            <option value="1">Very low</option>
          </Select>
        </Field>
      </div>
      {kind === "journal" ? (
        <>
          <Field label="Title (optional)" htmlFor="j-title">
            <Input id="j-title" name="title" maxLength={160} defaultValue={entry?.title ?? ""} />
          </Field>
          <Field label="Entry" htmlFor="j-body" error={state.fieldErrors?.body}>
            <Textarea id="j-body" name="body" maxLength={20000} defaultValue={entry?.kind === "journal" ? entry.body : ""} className="min-h-40" placeholder="How was today?" />
          </Field>
        </>
      ) : (
        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-[13px] font-medium text-text-muted">Three things you&apos;re grateful for</legend>
          {[1, 2, 3].map((n) => (
            <Input key={n} name={`g${n}`} maxLength={300} defaultValue={lines[n - 1] ?? ""} placeholder={`${n}.`} aria-label={`Gratitude ${n}`} />
          ))}
          {state.fieldErrors?.g1 ? <p className="text-caption text-danger" role="alert">{state.fieldErrors.g1}</p> : null}
        </fieldset>
      )}
      <p className="text-caption text-text-subtle">Private to you. Never sent to AI unless you turn that on in Settings.</p>
      <div className="flex items-center justify-between">
        <Saved state={state} text={entry ? "Entry updated." : "Entry saved."} />
        <Button type="submit" loading={pending}>{entry ? "Save changes" : "Save entry"}</Button>
      </div>
    </form>
  );
}
