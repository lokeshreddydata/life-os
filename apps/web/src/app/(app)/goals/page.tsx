import type { Metadata } from "next";
import { CalendarClock, Link2, Target } from "lucide-react";
import { daysLeft } from "@lifeos/business-logic";
import { listGoals } from "@lifeos/database";
import { deleteGoalAction, linkHabitAction } from "@/actions/lifestyle";
import { requireProfile } from "@/lib/auth";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/health/range-tabs";
import { GoalForm, GoalProgress, GoalStatusButtons } from "@/components/lifestyle/forms";
import { ConfirmDelete } from "@/components/lifestyle/confirm-delete";

export const metadata: Metadata = { title: "Goals" };

const TIMEFRAME: Record<string, string> = { daily: "Daily", weekly: "Weekly", monthly: "Monthly", long_term: "Long term" };
const STATUS_TONE: Record<string, "accent" | "success" | "neutral" | "warning"> = { active: "accent", completed: "success", paused: "neutral", abandoned: "neutral" };
const STATUS_LABEL: Record<string, string> = { active: "Active", completed: "Completed", paused: "Paused", abandoned: "Let go" };

export default async function GoalsPage() {
  const { supabase } = await requireProfile();
  const { today, goals, unlinkedHabits } = await listGoals(supabase);
  const active = goals.filter((g) => g.goal.status === "active");
  const other = goals.filter((g) => g.goal.status !== "active");

  return (
    <div className="space-y-5 lo-fade-in">
      <PageHeader title="Goals" subtitle="What you're working towards, and the habits and tasks that get you there." />

      {goals.length === 0 ? (
        <EmptyState icon={<Target size={24} />} title="No goals yet" body="Create a goal below and link the habits that build towards it." />
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {active.map(({ goal, habits, tasks, suggestedProgress }) => {
          const left = daysLeft(goal.target_date, today);
          return (
            <Card key={goal.id}>
              <CardHeader
                icon={<Target size={16} />}
                title={goal.title}
                subtitle={`${TIMEFRAME[goal.timeframe]} · ${goal.priority} priority`}
                action={<ConfirmDelete action={deleteGoalAction.bind(null, goal.id)} label={`Delete ${goal.title}`} />}
              />
              {goal.description ? <p className="-mt-1 mb-3 text-[13.5px] text-text-muted">{goal.description}</p> : null}
              {left !== null ? (
                <p className={`mb-3 flex items-center gap-1.5 text-[13px] ${left < 0 ? "text-warning" : "text-text-muted"}`}>
                  <CalendarClock size={14} />
                  {left > 0 ? `${left} days left` : left === 0 ? "Due today" : `${-left} days past the target date, adjust it whenever you like`}
                </p>
              ) : null}
              <GoalProgress id={goal.id} value={goal.progress_pct} suggested={suggestedProgress} />
              <div className="mt-4 space-y-2">
                <p className="text-[13px] font-medium text-text-muted">Linked habits</p>
                {habits.length ? (
                  <ul className="space-y-1.5">
                    {habits.map(({ habit, rate30 }) => (
                      <li key={habit.id} className="flex items-center gap-2 text-[13.5px]">
                        <Link2 size={13} className="text-text-subtle" />
                        <span className="flex-1">{habit.name}</span>
                        <span className="text-caption text-text-muted">{rate30 === null ? "No data yet" : `${rate30}% last 30 days`}</span>
                        <form action={async () => { "use server"; await linkHabitAction(habit.id, null); }}>
                          <button className="text-caption text-text-subtle hover:text-danger" aria-label={`Unlink ${habit.name}`}>Unlink</button>
                        </form>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-caption text-text-subtle">No habits linked.</p>
                )}
                {unlinkedHabits.length ? (
                  <form
                    action={async (f: FormData) => {
                      "use server";
                      const id = String(f.get("habitId") ?? "");
                      if (id) await linkHabitAction(id, goal.id);
                    }}
                    className="flex gap-2"
                  >
                    <select name="habitId" aria-label="Habit to link" className="h-9 flex-1 rounded-lg border border-border bg-surface px-2 text-[13px]">
                      {unlinkedHabits.map((h) => (
                        <option key={h.id} value={h.id}>{h.name}</option>
                      ))}
                    </select>
                    <button className="rounded-lg border border-border px-3 text-[13px] hover:bg-surface-2">Link habit</button>
                  </form>
                ) : null}
                {tasks.total ? (
                  <p className="text-caption text-text-muted">
                    Tasks: {tasks.done} of {tasks.total} done
                  </p>
                ) : null}
              </div>
              <div className="mt-4 border-t border-border pt-3">
                <GoalStatusButtons id={goal.id} status={goal.status} />
              </div>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader title="New goal" />
        <GoalForm habits={unlinkedHabits.map((h) => ({ id: h.id, name: h.name }))} />
      </Card>

      {other.length ? (
        <Card>
          <CardHeader title="Other goals" />
          <ul className="divide-y divide-border">
            {other.map(({ goal }) => (
              <li key={goal.id} className="flex flex-wrap items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-medium">{goal.title}</p>
                  <p className="text-caption text-text-muted">{goal.progress_pct}%{goal.completed_at ? ` · completed ${goal.completed_at.slice(0, 10)}` : ""}</p>
                </div>
                <Badge tone={STATUS_TONE[goal.status]}>{STATUS_LABEL[goal.status]}</Badge>
                <GoalStatusButtons id={goal.id} status={goal.status} />
                <ConfirmDelete action={deleteGoalAction.bind(null, goal.id)} label={`Delete ${goal.title}`} />
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
