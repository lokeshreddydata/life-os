import type { Metadata } from "next";
import { addDays, currentStreak, dateRange, isHabitDueOn, localDate, statusCredit, type HabitLogLite } from "@lifeos/business-logic";
import { listHabitLogs, listHabits } from "@lifeos/database";
import { requireProfile } from "@/lib/auth";
import { HabitManager, type HabitView } from "@/components/habits/habit-manager";

export const metadata: Metadata = { title: "Habits" };

export default async function HabitsPage({ searchParams }: PageProps<"/habits">) {
  const { supabase, profile } = await requireProfile();
  const { new: openNew } = await searchParams;
  const today = localDate(profile.timezone);
  const from = addDays(today, -89);
  const [habits, logs] = await Promise.all([listHabits(supabase, { includeArchived: true }), listHabitLogs(supabase, from, today)]);

  const byHabit = new Map<string, HabitLogLite[]>();
  for (const l of logs) byHabit.set(l.habit_id, [...(byHabit.get(l.habit_id) ?? []), { log_date: l.log_date, status: l.status }]);

  const last30 = dateRange(addDays(today, -29), today);
  const views: HabitView[] = habits.map((habit) => {
    const hl = byHabit.get(habit.id) ?? [];
    const statusByDate = new Map(hl.map((l) => [l.log_date, l.status]));
    let credit = 0;
    let countable = 0;
    const history = last30.map((date) => {
      const scheduled = isHabitDueOn({ ...habit, is_archived: false }, date, hl) || statusByDate.has(date);
      const status = statusByDate.get(date) ?? null;
      // Past scheduled days without a log count as missed; today is still pending.
      if (scheduled && (status !== null || date < today)) {
        const c = status === null ? 0 : statusCredit(status);
        if (c !== null) {
          credit += c;
          countable += 1;
        }
      }
      return { date, scheduled, status };
    });
    return {
      habit,
      streak: habit.is_archived ? 0 : currentStreak(habit, hl, today),
      rate30: countable ? Math.round((credit / countable) * 100) : null,
      totalLogs: hl.filter((l) => l.status === "completed" || l.status === "partial").length,
      history,
    };
  });

  return <HabitManager habits={views} openNew={openNew === "1"} />;
}
