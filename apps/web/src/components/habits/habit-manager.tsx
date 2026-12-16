"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, Bell, Flame, Pencil, Plus, Trash2 } from "lucide-react";
import {
  HABIT_CATEGORIES,
  HABIT_CATEGORY_LABELS,
  HABIT_FREQUENCIES,
  HABIT_FREQUENCY_LABELS,
  WEEKDAY_SHORT_LABELS,
  type Habit,
  type HabitCategory,
  type HabitFrequency,
} from "@lifeos/types";
import { archiveHabitAction, deleteHabitAction, saveHabitAction } from "@/actions/habits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/field";
import { cn } from "@/lib/cn";

export interface HabitView {
  habit: Habit;
  streak: number;
  rate30: number | null;
  totalLogs: number;
  history: { date: string; scheduled: boolean; status: string | null }[];
}

function describeFrequency(h: Habit) {
  switch (h.frequency) {
    case "daily":
      return "Every day";
    case "weekdays":
      return h.weekdays.map((d) => WEEKDAY_SHORT_LABELS[d - 1]).join(", ");
    case "weekly":
      return `${h.times_per_week}× per week`;
    case "custom":
      return `Every ${h.interval_days} days`;
    default:
      return h.frequency;
  }
}

const DOT: Record<string, string> = {
  completed: "bg-accent",
  partial: "bg-accent/45",
  skipped: "bg-text-subtle/40",
  not_applicable: "bg-text-subtle/25",
};

function HabitForm({ habit, onDone }: { habit: Habit | null; onDone: () => void }) {
  const [pending, start] = useTransition();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [frequency, setFrequency] = useState<HabitFrequency>((habit?.frequency as HabitFrequency) ?? "daily");
  const [weekdays, setWeekdays] = useState<number[]>(habit?.weekdays ?? [1, 2, 3, 4, 5]);
  const [reminder, setReminder] = useState(habit?.reminder_enabled ?? false);

  function submit(form: FormData) {
    const num = (k: string) => (form.get(k) ? Number(form.get(k)) : null);
    const input = {
      name: form.get("name"),
      description: (form.get("description") as string) || null,
      category: form.get("category"),
      frequency,
      weekdays,
      timesPerWeek: num("timesPerWeek"),
      intervalDays: num("intervalDays"),
      targetValue: num("targetValue"),
      targetUnit: (form.get("targetUnit") as string) || null,
      reminderEnabled: reminder,
      reminderTime: reminder ? (form.get("reminderTime") as string) : null,
    };
    setError(null);
    start(async () => {
      const res = await saveHabitAction(habit?.id ?? null, input);
      if (res.ok) onDone();
      else {
        setErrors(res.fieldErrors ?? {});
        setError(res.error ?? null);
      }
    });
  }

  return (
    <form action={submit} className="space-y-4" noValidate>
      <FormError message={error} />
      <Field label="Name" htmlFor="name" error={errors.name}>
        <Input id="name" name="name" defaultValue={habit?.name} placeholder="e.g. Walk 20 minutes" maxLength={120} required autoFocus />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Category" htmlFor="category" error={errors.category}>
          <Select id="category" name="category" defaultValue={habit?.category ?? "health"}>
            {HABIT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {HABIT_CATEGORY_LABELS[c]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Frequency" htmlFor="frequency">
          <Select id="frequency" value={frequency} onChange={(e) => setFrequency(e.target.value as HabitFrequency)}>
            {HABIT_FREQUENCIES.map((f) => (
              <option key={f} value={f}>
                {HABIT_FREQUENCY_LABELS[f]}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {frequency === "weekdays" && (
        <Field label="On these days" htmlFor="weekdays" error={errors.weekdays}>
          <div id="weekdays" className="grid grid-cols-7 gap-1.5">
            {WEEKDAY_SHORT_LABELS.map((label, i) => {
              const d = i + 1;
              const on = weekdays.includes(d);
              return (
                <button
                  key={label}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setWeekdays(on ? weekdays.filter((x) => x !== d) : [...weekdays, d])}
                  className={cn("h-9 rounded-lg text-[12.5px] font-medium transition-colors", on ? "bg-accent text-accent-fg" : "bg-surface-2 text-text-muted")}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </Field>
      )}
      {frequency === "weekly" && (
        <Field label="Times per week" htmlFor="timesPerWeek" error={errors.timesPerWeek}>
          <Input id="timesPerWeek" name="timesPerWeek" type="number" min={1} max={7} defaultValue={habit?.times_per_week ?? 3} />
        </Field>
      )}
      {frequency === "custom" && (
        <Field label="Repeat every N days" htmlFor="intervalDays" error={errors.intervalDays}>
          <Input id="intervalDays" name="intervalDays" type="number" min={2} max={365} defaultValue={habit?.interval_days ?? 2} />
        </Field>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Target (optional)" htmlFor="targetValue" error={errors.targetValue}>
          <Input id="targetValue" name="targetValue" type="number" step="any" min={0} defaultValue={habit?.target_value ?? ""} />
        </Field>
        <Field label="Unit" htmlFor="targetUnit">
          <Input id="targetUnit" name="targetUnit" placeholder="pages, minutes…" maxLength={30} defaultValue={habit?.target_unit ?? ""} />
        </Field>
      </div>
      <div className="rounded-xl border border-border p-3">
        <label className="flex items-center justify-between text-[14px]">
          <span className="flex items-center gap-2">
            <Bell size={15} className="text-text-muted" /> Reminder
          </span>
          <input type="checkbox" checked={reminder} onChange={(e) => setReminder(e.target.checked)} className="h-4 w-4 accent-[var(--color-accent)]" />
        </label>
        {reminder && (
          <Field label="Time" htmlFor="reminderTime" error={errors.reminderTime} className="mt-3" hint="The LIFEOS Android app reminds you at this time when notifications are on (see Reminders).">
            <Input id="reminderTime" name="reminderTime" type="time" defaultValue={habit?.reminder_time?.slice(0, 5) ?? "08:00"} />
          </Field>
        )}
      </div>
      <Field label="Notes (optional)" htmlFor="description">
        <Textarea id="description" name="description" defaultValue={habit?.description ?? ""} maxLength={1000} />
      </Field>
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={pending}>
          {habit ? "Save changes" : "Create habit"}
        </Button>
      </div>
    </form>
  );
}

export function HabitManager({ habits, openNew }: { habits: HabitView[]; openNew: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState<Habit | null | "new">(openNew ? "new" : null);
  const [showArchived, setShowArchived] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Habit | null>(null);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const active = habits.filter((h) => !h.habit.is_archived);
  const archived = habits.filter((h) => h.habit.is_archived);
  const list = showArchived ? archived : active;

  const close = () => {
    setEditing(null);
    if (openNew) router.replace("/habits");
  };

  return (
    <div className="space-y-6 lo-fade-in">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-headline font-semibold tracking-tight">Habits</h1>
          <p className="text-sm text-text-muted">Build routines that stick. Skipped and N/A days never count against you.</p>
        </div>
        <Button onClick={() => setEditing("new")}>
          <Plus size={16} /> New habit
        </Button>
      </div>

      <div className="flex gap-1 rounded-xl bg-surface-2 p-1 text-[13px] w-fit" role="tablist">
        {[
          { k: false, l: `Active (${active.length})` },
          { k: true, l: `Archived (${archived.length})` },
        ].map((t) => (
          <button
            key={String(t.k)}
            role="tab"
            aria-selected={showArchived === t.k}
            onClick={() => setShowArchived(t.k)}
            className={cn("rounded-lg px-3 py-1.5 font-medium", showArchived === t.k ? "bg-surface shadow-sm" : "text-text-muted")}
          >
            {t.l}
          </button>
        ))}
      </div>

      <FormError message={error} />

      {list.length === 0 ? (
        <EmptyState
          title={showArchived ? "No archived habits" : "No habits yet"}
          body={showArchived ? "Archived habits keep their full history and can be restored anytime." : "Start with one small, specific habit. You can schedule it daily, on certain weekdays, a few times a week, or every few days."}
          action={showArchived ? undefined : <Button onClick={() => setEditing("new")}>Create your first habit</Button>}
        />
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {list.map(({ habit, streak, rate30, totalLogs, history }) => (
            <li key={habit.id} className="lo-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-semibold">{habit.name}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <Badge>{HABIT_CATEGORY_LABELS[habit.category as HabitCategory]}</Badge>
                    <Badge tone="accent">{describeFrequency(habit)}</Badge>
                    {habit.reminder_enabled ? (
                      <Badge>
                        <Bell size={10} className="mr-1" />
                        {habit.reminder_time?.slice(0, 5)}
                      </Badge>
                    ) : null}
                  </div>
                </div>
                <div className="flex shrink-0 gap-0.5">
                  {!habit.is_archived && (
                    <Button variant="ghost" size="icon" onClick={() => setEditing(habit)} aria-label={`Edit ${habit.name}`}>
                      <Pencil size={15} />
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={pending}
                    aria-label={habit.is_archived ? `Restore ${habit.name}` : `Archive ${habit.name}`}
                    title={habit.is_archived ? "Restore" : "Archive (keeps history)"}
                    onClick={() =>
                      start(async () => {
                        const r = await archiveHabitAction(habit.id, !habit.is_archived);
                        setError(r.error ?? null);
                      })
                    }
                  >
                    {habit.is_archived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => setConfirmDelete(habit)} aria-label={`Delete ${habit.name}`} title="Delete permanently">
                    <Trash2 size={15} />
                  </Button>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-surface-2/70 py-2">
                  <p className="flex items-center justify-center gap-1 text-[17px] font-semibold tabular-nums">
                    {streak > 0 ? <Flame size={14} className="text-activity" /> : null}
                    {streak}
                  </p>
                  <p className="text-caption text-text-subtle">{habit.frequency === "weekly" ? "week streak" : "day streak"}</p>
                </div>
                <div className="rounded-lg bg-surface-2/70 py-2">
                  <p className="text-[17px] font-semibold tabular-nums">{rate30 === null ? "—" : `${rate30}%`}</p>
                  <p className="text-caption text-text-subtle">last 30 days</p>
                </div>
                <div className="rounded-lg bg-surface-2/70 py-2">
                  <p className="text-[17px] font-semibold tabular-nums">{totalLogs}</p>
                  <p className="text-caption text-text-subtle">check-ins (90d)</p>
                </div>
              </div>
              <div className="mt-3 flex gap-[3px]" aria-label="Last 30 days">
                {history.map((h) => (
                  <span
                    key={h.date}
                    title={`${h.date}: ${h.status ?? (h.scheduled ? "not logged" : "not scheduled")}`}
                    className={cn(
                      "h-5 flex-1 rounded-[3px]",
                      h.status ? DOT[h.status] : h.scheduled ? "bg-border" : "bg-surface-2/50",
                    )}
                  />
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={editing !== null} onClose={close} title={editing === "new" ? "New habit" : "Edit habit"}>
        {editing !== null ? <HabitForm key={editing === "new" ? "new" : editing.id} habit={editing === "new" ? null : editing} onDone={close} /> : null}
      </Dialog>

      <Dialog open={confirmDelete !== null} onClose={() => setConfirmDelete(null)} title="Delete habit permanently?">
        <p className="text-sm text-text-muted">
          This removes <span className="font-medium text-text">{confirmDelete?.name}</span> and its entire history. To keep the history, archive it instead.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirmDelete(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={pending}
            onClick={() =>
              start(async () => {
                if (!confirmDelete) return;
                const r = await deleteHabitAction(confirmDelete.id);
                setError(r.error ?? null);
                setConfirmDelete(null);
              })
            }
          >
            Delete permanently
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
