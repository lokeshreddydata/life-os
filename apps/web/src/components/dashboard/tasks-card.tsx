"use client";
import { useActionState, useEffect, useRef, useTransition } from "react";
import { CircleCheck, Target, Trash2 } from "lucide-react";
import type { DailyTask } from "@lifeos/types";
import { addTaskAction, deleteTaskAction, toggleTaskAction } from "@/actions/tracking";
import { initialActionState } from "@/actions/types";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/field";
import { cn } from "@/lib/cn";

export function TasksCard({ tasks, today, goals }: { tasks: DailyTask[]; today: string; goals: { id: string; title: string; timeframe: string }[] }) {
  const [state, action, pending] = useActionState(addTaskAction, initialActionState);
  const [, start] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);
  const done = tasks.filter((t) => t.status === "done").length;

  return (
    <Card>
      <CardHeader icon={<Target size={16} />} title="Today's goals" subtitle={tasks.length ? `${done} of ${tasks.length} complete` : "Plan what matters today"} />
      <form ref={formRef} action={action} className="mb-3 flex gap-2">
        <Input name="title" placeholder="Add a goal or task for today" maxLength={200} aria-label="New task" required />
        <Button type="submit" variant="secondary" loading={pending}>Add</Button>
      </form>
      {state.fieldErrors?.title ? <p className="mb-2 text-[13px] text-danger">{state.fieldErrors.title}</p> : null}
      {tasks.length === 0 ? (
        <p className="py-4 text-center text-[13px] text-text-subtle">Nothing planned yet. Add one thing you want to get done today.</p>
      ) : (
        <ul className="space-y-1">
          {tasks.map((t) => {
            const isDone = t.status === "done";
            const overdue = t.due_date !== null && t.due_date < today;
            return (
              <li key={t.id} className="group flex items-center gap-3 rounded-lg px-1 py-1.5 hover:bg-surface-2/60">
                <button
                  type="button"
                  onClick={() => start(async () => void (await toggleTaskAction(t.id, !isDone)))}
                  aria-label={isDone ? `Mark "${t.title}" not done` : `Mark "${t.title}" done`}
                  className={cn("shrink-0 transition-colors", isDone ? "text-success" : "text-text-subtle hover:text-text")}
                >
                  <CircleCheck size={20} />
                </button>
                <span className={cn("flex-1 text-[14px]", isDone && "text-text-subtle line-through")}>
                  {t.title}
                  {overdue ? <span className="ml-2 text-caption text-warning">from {t.due_date}</span> : null}
                </span>
                <button
                  type="button"
                  onClick={() => start(async () => void (await deleteTaskAction(t.id)))}
                  aria-label={`Delete "${t.title}"`}
                  className="text-text-subtle opacity-0 transition-opacity hover:text-danger focus:opacity-100 group-hover:opacity-100"
                >
                  <Trash2 size={15} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {goals.length ? (
        <div className="mt-4 border-t border-border pt-3">
          <p className="mb-1.5 text-caption font-medium text-text-muted">Active goals</p>
          <ul className="space-y-1 text-[13px]">
            {goals.map((g) => (
              <li key={g.id} className="flex justify-between">
                <span>{g.title}</span>
                <span className="text-text-subtle">{g.timeframe.replace("_", " ")}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Card>
  );
}
