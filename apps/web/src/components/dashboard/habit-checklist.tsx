"use client";
import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { Check, Flame, ListChecks, Minus, SkipForward, Slash } from "lucide-react";
import type { DashboardHabit } from "@lifeos/database";
import { HABIT_CATEGORY_LABELS, type HabitCategory, type HabitLogStatus } from "@lifeos/types";
import { logHabitAction } from "@/actions/tracking";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

const OPTIONS: { status: HabitLogStatus; label: string; icon: typeof Check }[] = [
  { status: "completed", label: "Done", icon: Check },
  { status: "partial", label: "Partly", icon: Minus },
  { status: "skipped", label: "Skip", icon: SkipForward },
  { status: "not_applicable", label: "N/A", icon: Slash },
];

export function HabitChecklist({ habits }: { habits: DashboardHabit[] }) {
  const [, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [optimistic, setOptimistic] = useOptimistic(habits, (state, update: { id: string; status: HabitLogStatus | null }) =>
    state.map((h) => (h.habit.id === update.id ? { ...h, status: update.status } : h)),
  );

  const set = (id: string, current: HabitLogStatus | null, status: HabitLogStatus) => {
    const next = current === status ? null : status; // tap again to clear
    setError(null);
    start(async () => {
      setOptimistic({ id, status: next });
      const res = await logHabitAction(id, next);
      if (res.error) setError(res.error);
    });
  };

  const done = optimistic.filter((h) => h.status === "completed").length;

  return (
    <Card>
      <CardHeader
        icon={<ListChecks size={16} />}
        title="Today's habits"
        subtitle={habits.length ? `${done} of ${habits.length} done` : undefined}
        action={
          <Link href="/habits" className="text-[13px] text-text-muted hover:text-text">
            Manage
          </Link>
        }
      />
      {error ? <p className="mb-3 text-[13px] text-danger">{error}</p> : null}
      {optimistic.length === 0 ? (
        <EmptyState
          title="No habits due today"
          body="Create a habit and it will show up here on the days it's scheduled."
          action={
            <Link href="/habits?new=1">
              <Button size="sm">Create a habit</Button>
            </Link>
          }
        />
      ) : (
        <ul className="divide-y divide-border">
          {optimistic.map(({ habit, status, streak }) => (
            <li key={habit.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
              <button
                type="button"
                onClick={() => set(habit.id, status, "completed")}
                aria-label={status === "completed" ? `Mark ${habit.name} not done` : `Mark ${habit.name} done`}
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-all",
                  status === "completed" ? "border-accent bg-accent text-accent-fg" : "border-border hover:border-accent",
                )}
              >
                {status === "completed" ? <Check size={15} strokeWidth={3} /> : null}
              </button>
              <div className="min-w-[10rem] flex-1">
                <p className={cn("truncate text-[14px] font-medium", status && status !== "completed" && status !== "partial" && "text-text-subtle line-through")}>
                  {habit.name}
                </p>
                <p className="flex items-center gap-2 text-caption text-text-subtle">
                  {HABIT_CATEGORY_LABELS[habit.category as HabitCategory]}
                  {streak > 0 ? (
                    <span className="inline-flex items-center gap-0.5 text-activity">
                      <Flame size={12} /> {streak} {habit.frequency === "weekly" ? "wk" : "day"} streak
                    </span>
                  ) : null}
                </p>
              </div>
              <div className="flex gap-1" role="group" aria-label={`Status for ${habit.name}`}>
                {OPTIONS.slice(1).map((o) => {
                  const Icon = o.icon;
                  const active = status === o.status;
                  return (
                    <button
                      key={o.status}
                      type="button"
                      onClick={() => set(habit.id, status, o.status)}
                      aria-pressed={active}
                      title={o.label}
                      className={cn(
                        "inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11.5px] transition-colors",
                        active ? "bg-surface-2 text-text" : "text-text-subtle hover:bg-surface-2 hover:text-text",
                      )}
                    >
                      <Icon size={12} />
                      {o.label}
                    </button>
                  );
                })}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
