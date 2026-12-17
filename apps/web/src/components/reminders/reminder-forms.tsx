"use client";
import { useActionState, useState, useTransition } from "react";
import { REMINDER_TYPE_LABELS, type ReminderType } from "@lifeos/business-logic";
import { WEEKDAY_SHORT_LABELS } from "@lifeos/types";
import { REMINDER_KINDS } from "@lifeos/validation";
import { addReminderAction, savePrefsAction, toggleReminderAction } from "@/actions/reminders";
import { initialActionState } from "@/actions/types";
import { Button } from "@/components/ui/button";
import { Field, FormError, FormNotice, Input, Select } from "@/components/ui/field";
import { cn } from "@/lib/cn";

export function PrefsForm({ prefs }: { prefs: { push_enabled: boolean; quiet_hours_start: string | null; quiet_hours_end: string | null; max_per_day: number } }) {
  const [state, action, pending] = useActionState(savePrefsAction, initialActionState);
  // Controlled, so a validation error doesn't clear what was typed.
  const [on, setOn] = useState(prefs.push_enabled);
  const [from, setFrom] = useState(prefs.quiet_hours_start?.slice(0, 5) ?? "");
  const [until, setUntil] = useState(prefs.quiet_hours_end?.slice(0, 5) ?? "");
  const [max, setMax] = useState(String(prefs.max_per_day));
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-4">
      <label className="flex items-center justify-between gap-3 rounded-xl border border-border p-3 text-[14px]">
        <span>Send reminders to my phone</span>
        <input type="checkbox" name="pushEnabled" checked={on} onChange={(ev) => setOn(ev.target.checked)} className="h-4 w-4 accent-[var(--color-accent)]" />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Quiet from" htmlFor="quietHoursStart" error={e.quietHoursStart}>
          <Input id="quietHoursStart" name="quietHoursStart" type="time" value={from} onChange={(ev) => setFrom(ev.target.value)} />
        </Field>
        <Field label="Quiet until" htmlFor="quietHoursEnd" error={e.quietHoursEnd}>
          <Input id="quietHoursEnd" name="quietHoursEnd" type="time" value={until} onChange={(ev) => setUntil(ev.target.value)} />
        </Field>
      </div>
      <Field label="At most this many a day" htmlFor="maxPerDay" error={e.maxPerDay} hint="Past this number, the day's later reminders are skipped.">
        <Input id="maxPerDay" name="maxPerDay" type="number" min={0} max={48} value={max} onChange={(ev) => setMax(ev.target.value)} />
      </Field>
      <FormError message={state.error} />
      <FormNotice message={state.ok ? state.message : null} />
      <Button type="submit" loading={pending}>
        Save notification settings
      </Button>
    </form>
  );
}

const DEFAULT_TITLES: Record<string, string> = { custom: "" };

export function AddReminderForm() {
  const [type, setType] = useState<(typeof REMINDER_KINDS)[number]>("water");
  const [title, setTitle] = useState(REMINDER_TYPE_LABELS.water);
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5, 6, 7]);
  const [repeat, setRepeat] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();

  function submit(ev: React.FormEvent<HTMLFormElement>) {
    // onSubmit rather than a form action, so a validation error keeps what was typed.
    ev.preventDefault();
    const el = ev.currentTarget;
    const form = new FormData(el);
    setErrors({});
    setError(null);
    setDone(false);
    const input = {
      reminderType: type,
      title,
      timeOfDay: form.get("timeOfDay"),
      daysOfWeek: days,
      repeatEveryMinutes: repeat ? Number(form.get("repeatEveryMinutes")) : null,
      endTime: repeat ? form.get("endTime") || null : null,
    };
    start(async () => {
      const r = await addReminderAction(input);
      if (r.ok) {
        setDone(true);
        setRepeat(false);
        setDays([1, 2, 3, 4, 5, 6, 7]);
        el.reset();
      } else {
        setErrors(r.fieldErrors ?? {});
        setError(r.error ?? null);
      }
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Type" htmlFor="reminderType">
          <Select
            id="reminderType"
            value={type}
            onChange={(e) => {
              const t = e.target.value as (typeof REMINDER_KINDS)[number];
              setType(t);
              setTitle(DEFAULT_TITLES[t] ?? REMINDER_TYPE_LABELS[t as ReminderType]);
            }}
          >
            {REMINDER_KINDS.map((k) => (
              <option key={k} value={k}>
                {REMINDER_TYPE_LABELS[k]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Time" htmlFor="timeOfDay" error={errors.timeOfDay}>
          <Input id="timeOfDay" name="timeOfDay" type="time" defaultValue="09:00" required />
        </Field>
      </div>
      <Field label="Name" htmlFor="title" error={errors.title}>
        <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required />
      </Field>
      <Field label="Days" htmlFor="days" error={errors.daysOfWeek}>
        <div id="days" className="grid grid-cols-7 gap-1.5">
          {WEEKDAY_SHORT_LABELS.map((label, i) => {
            const d = i + 1;
            const on = days.includes(d);
            return (
              <button
                key={label}
                type="button"
                aria-pressed={on}
                onClick={() => setDays(on ? days.filter((x) => x !== d) : [...days, d])}
                className={cn("h-9 rounded-lg text-[12.5px] font-medium transition-colors", on ? "bg-accent text-accent-fg" : "bg-surface-2 text-text-muted")}
              >
                {label}
              </button>
            );
          })}
        </div>
      </Field>
      <label className="flex items-center gap-2 text-[14px]">
        <input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} className="h-4 w-4 accent-[var(--color-accent)]" />
        Repeat during the day
      </label>
      {repeat ? (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Every (minutes)" htmlFor="repeatEveryMinutes" error={errors.repeatEveryMinutes}>
            <Input id="repeatEveryMinutes" name="repeatEveryMinutes" type="number" min={15} max={720} defaultValue={120} />
          </Field>
          <Field label="Until" htmlFor="endTime" error={errors.endTime}>
            <Input id="endTime" name="endTime" type="time" defaultValue="20:00" />
          </Field>
        </div>
      ) : null}
      <FormError message={error} />
      <FormNotice message={done ? "Reminder added." : null} />
      <Button type="submit" loading={pending}>
        Add reminder
      </Button>
    </form>
  );
}

export function ReminderSwitch({ id, enabled, title }: { id: string; enabled: boolean; title: string }) {
  const [pending, start] = useTransition();
  const [on, setOn] = useState(enabled);
  return (
    <input
      type="checkbox"
      role="switch"
      aria-label={`${title} on`}
      checked={on}
      disabled={pending}
      onChange={(e) => {
        const next = e.target.checked;
        setOn(next);
        start(async () => {
          const r = await toggleReminderAction(id, next);
          if (r.error) setOn(!next);
        });
      }}
      className="h-4 w-4 accent-[var(--color-accent)]"
    />
  );
}
