/**
 * Rule-based daily briefing built only from the user's real data. (The AI
 * briefing in Phase 5 layers on top; this one works without any AI key.)
 */
export interface BriefingInput {
  greeting: string;
  name: string | null;
  pendingHabits: number;
  dueHabits: number;
  waterMl: number | null;
  waterTargetMl: number | null;
  steps: number | null;
  stepTarget: number | null;
  exerciseMinutes: number | null;
  exerciseTarget: number | null;
  sleepLogged: boolean;
  moodLogged: boolean;
  tasksDue: number;
  tasksDone: number;
  activeGoals: number;
}

export interface Briefing {
  headline: string;
  subline: string;
  priorities: string[];
}

export function buildDailyBriefing(i: BriefingInput): Briefing {
  const priorities: string[] = [];
  if (i.dueHabits === 0) priorities.push("Add a habit you want to build. Small and specific works best.");
  else if (i.pendingHabits > 0)
    priorities.push(`Complete ${i.pendingHabits} remaining habit${i.pendingHabits === 1 ? "" : "s"} for today.`);

  if (i.waterTargetMl) {
    const left = i.waterTargetMl - (i.waterMl ?? 0);
    if (left > 0) priorities.push(`Reach your hydration target (${Math.round(left)} ml to go).`);
  }
  if (i.stepTarget && (i.steps ?? 0) < i.stepTarget) priorities.push("Keep moving toward today's step target.");
  else if (i.exerciseTarget && (i.exerciseMinutes ?? 0) < i.exerciseTarget)
    priorities.push("Fit in your planned exercise.");

  const tasksLeft = i.tasksDue - i.tasksDone;
  if (tasksLeft > 0) priorities.push(`Finish ${tasksLeft} task${tasksLeft === 1 ? "" : "s"} due today.`);
  if (!i.sleepLogged) priorities.push("Log last night's sleep.");
  if (!i.moodLogged) priorities.push("Take 10 seconds for a mood check-in.");

  const done = priorities.length === 0;
  return {
    headline: `${i.greeting}${i.name ? `, ${i.name}` : ""}`,
    subline: done ? "Everything planned for today is done. Nice work." : "Your LIFEOS daily briefing.",
    priorities: priorities.slice(0, 5),
  };
}
