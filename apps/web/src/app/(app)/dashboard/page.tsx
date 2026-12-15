import type { Metadata } from "next";
import Link from "next/link";
import { Activity, Droplets, Dumbbell, Footprints, Gauge, ListChecks, Moon, Scale, Smile } from "lucide-react";
import { BMI_DISCLAIMER, formatDuration, formatLongDate, formatVolume, formatWeight, kgToLb } from "@lifeos/business-logic";
import { getDashboardData } from "@lifeos/database";
import { requireProfile } from "@/lib/auth";
import { BriefingCard } from "@/components/dashboard/briefing-card";
import { ScoreCard } from "@/components/dashboard/score-card";
import { MetricTile } from "@/components/dashboard/metric-tile";
import { HabitChecklist } from "@/components/dashboard/habit-checklist";
import { QuickLog } from "@/components/dashboard/quick-log";
import { TasksCard } from "@/components/dashboard/tasks-card";
import { WeeklyChart } from "@/components/dashboard/weekly-chart";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Home" };

const MOOD_LABEL = ["", "Very low", "Low", "Okay", "Good", "Great"];

export default async function DashboardPage() {
  const { supabase } = await requireProfile();
  const d = await getDashboardData(supabase);
  if (!d) return null;
  const units = d.profile.unit_system as "metric" | "imperial";
  const pct = (v: number | null, t: number | null) => (v !== null && t ? (v / t) * 100 : null);
  const weightDelta = d.weight.latestKg !== null && d.weight.previousKg !== null ? d.weight.latestKg - d.weight.previousKg : null;

  return (
    <div className="space-y-5 lo-fade-in">
      {d.isEmpty ? (
        <div className="lo-card flex flex-col items-start gap-3 border-accent/30 bg-accent/5 p-5 sm:flex-row sm:items-center">
          <div className="flex-1">
            <p className="text-[15px] font-semibold">Your LIFEOS is ready</p>
            <p className="text-[13px] text-text-muted">
              Nothing is tracked yet, so there are no numbers to show. Log water, weight, sleep or a habit below and your dashboard fills in from your own data.
            </p>
          </div>
          <Link href="/habits?new=1">
            <Button size="sm">Create your first habit</Button>
          </Link>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.35fr_1fr]">
        <BriefingCard briefing={d.briefing} dateLabel={formatLongDate(d.today)} />
        <ScoreCard score={d.score} />
      </div>

      <section aria-label="Today's metrics" className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
        <MetricTile
          label="Habits"
          icon={<ListChecks size={15} />}
          color="var(--color-habits)"
          value={d.habits.completionRate === null ? null : String(d.habits.completionRate)}
          unit="%"
          sub={d.habits.totalActive ? `${d.habits.pending} pending` : "No habits yet"}
          progress={d.habits.completionRate}
        />
        <MetricTile
          label="Weight"
          icon={<Scale size={15} />}
          color="var(--color-activity)"
          value={d.weight.latestKg === null ? null : formatWeight(d.weight.latestKg, units).split(" ")[0]!}
          unit={units === "metric" ? "kg" : "lb"}
          sub={
            weightDelta !== null
              ? `${weightDelta > 0 ? "+" : ""}${(units === "metric" ? weightDelta : kgToLb(weightDelta)).toFixed(1)} since last`
              : d.weight.measuredOn
                ? d.weight.measuredOn === d.today
                  ? "Logged today"
                  : `on ${d.weight.measuredOn}`
                : undefined
          }
        />
        <MetricTile
          label="BMI"
          icon={<Gauge size={15} />}
          color="var(--color-personal)"
          value={d.bmi.value === null ? null : d.bmi.value.toFixed(1)}
          sub={
            d.bmi.value === null ? (
              d.profile.height_cm ? "Log weight to see BMI" : "Add height in Settings"
            ) : (
              <span title={BMI_DISCLAIMER}>Screening only · {d.bmi.label}</span>
            )
          }
        />
        <MetricTile
          label="Water"
          icon={<Droplets size={15} />}
          color="var(--color-water)"
          value={d.waterLogged ? formatVolume(d.waterMl, units) : null}
          sub={d.profile.water_target_ml ? `of ${formatVolume(d.profile.water_target_ml, units)}` : "No target set"}
          progress={pct(d.waterLogged ? d.waterMl : null, d.profile.water_target_ml)}
        />
        <MetricTile
          label="Sleep"
          icon={<Moon size={15} />}
          color="var(--color-sleep)"
          value={d.sleep.minutes === null ? null : formatDuration(d.sleep.minutes)}
          sub={d.sleep.quality ? `Quality ${d.sleep.quality}/5` : d.profile.sleep_target_minutes ? `Target ${formatDuration(d.profile.sleep_target_minutes)}` : undefined}
          progress={pct(d.sleep.minutes, d.profile.sleep_target_minutes)}
        />
        <MetricTile
          label="Steps"
          icon={<Footprints size={15} />}
          color="var(--color-nutrition)"
          value={d.steps === null ? null : d.steps.toLocaleString()}
          sub={d.profile.step_target ? `of ${d.profile.step_target.toLocaleString()}` : "No target set"}
          progress={pct(d.steps, d.profile.step_target)}
        />
        <MetricTile
          label="Exercise"
          icon={<Dumbbell size={15} />}
          color="var(--color-activity)"
          value={d.exerciseMinutes === null ? null : String(d.exerciseMinutes)}
          unit="min"
          sub={d.profile.exercise_target_minutes ? `of ${d.profile.exercise_target_minutes} min` : "No target set"}
          progress={pct(d.exerciseMinutes, d.profile.exercise_target_minutes)}
        />
        <MetricTile
          label="Mood"
          icon={<Smile size={15} />}
          color="var(--color-mental)"
          value={d.mood ? `${d.mood.mood}/5` : null}
          sub={d.mood ? MOOD_LABEL[d.mood.mood] : "No check-in yet"}
        />
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <HabitChecklist habits={d.habits.due} />
        <QuickLog units={units} mood={d.mood} />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.35fr_1fr]">
        <WeeklyChart week={d.week} />
        <TasksCard tasks={d.tasks} today={d.today} goals={d.activeGoals} />
      </div>

      <p className="flex items-center gap-1.5 pb-2 text-caption text-text-subtle">
        <Activity size={12} /> All numbers come from your own entries. LIFEOS does not provide medical advice.
      </p>
    </div>
  );
}
