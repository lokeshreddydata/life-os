import type { Metadata } from "next";
import { Dumbbell, Footprints } from "lucide-react";
import { parseTrendRange } from "@lifeos/business-logic";
import { getActivityHistory } from "@lifeos/database";
import { requireProfile } from "@/lib/auth";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader, RangeTabs } from "@/components/health/range-tabs";
import { Stat, StatGrid } from "@/components/health/stat";
import { TrendChart } from "@/components/health/trend-chart";
import { StepsEntryForm, WorkoutEntryForm } from "@/components/health/entry-forms";
import { EntryList } from "@/components/health/entry-list";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Activity" };

export default async function ActivityPage({ searchParams }: PageProps<"/health/activity">) {
  const { supabase } = await requireProfile();
  const range = parseTrendRange((await searchParams).range);
  const a = await getActivityHistory(supabase, range);
  const intensity: Record<string, string> = { low: "Low", moderate: "Moderate", high: "High" };

  return (
    <div className="space-y-5 lo-fade-in">
      <PageHeader title="Activity" subtitle="Steps and workouts from your own entries.">
        <RangeTabs basePath="/health/activity" current={range} />
      </PageHeader>

      <StatGrid>
        <Stat
          label="Average steps"
          value={a.stepStats.average === null ? null : Math.round(a.stepStats.average).toLocaleString()}
          sub={a.stepStats.loggedDays ? `${a.stepStats.loggedDays} of ${a.stepStats.totalDays} days logged` : "No steps logged yet"}
        />
        <Stat
          label="Step target days"
          value={a.stepsTarget?.logged ? `${a.stepsTarget.met} / ${a.stepsTarget.logged}` : null}
          sub={a.stepTarget ? `Target ${a.stepTarget.toLocaleString()}` : "Set a target in Settings"}
        />
        <Stat
          label="Exercise"
          value={a.totalExerciseMinutes === null ? null : `${a.totalExerciseMinutes} min`}
          sub={a.exerciseStats.loggedDays ? `Across ${a.exerciseStats.loggedDays} active ${a.exerciseStats.loggedDays === 1 ? "day" : "days"}` : "No workouts logged yet"}
        />
        <Stat
          label="Exercise target days"
          value={a.exerciseTarget?.logged ? `${a.exerciseTarget.met} / ${a.exerciseTarget.logged}` : null}
          sub={a.exerciseTargetMinutes ? `Target ${a.exerciseTargetMinutes} min` : "Set a target in Settings"}
        />
      </StatGrid>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader icon={<Footprints size={16} />} title="Steps" subtitle={`Last ${range} days`} />
          {a.stepStats.loggedDays ? (
            <TrendChart data={a.steps} kind="bar" color="var(--color-nutrition)" format="integer" target={a.stepTarget} valueName="Steps" label={`Bar chart of daily steps for the last ${range} days`} height={220} />
          ) : (
            <EmptyState icon={<Footprints size={22} />} title="No steps in this range" body="Log today's count below." />
          )}
        </Card>
        <Card>
          <CardHeader icon={<Dumbbell size={16} />} title="Exercise minutes" subtitle={`Last ${range} days`} />
          {a.exerciseStats.loggedDays ? (
            <TrendChart data={a.exercise} kind="bar" color="var(--color-activity)" format="integer" unit="min" target={a.exerciseTargetMinutes} valueName="Exercise" label={`Bar chart of daily exercise minutes for the last ${range} days`} height={220} />
          ) : (
            <EmptyState icon={<Dumbbell size={22} />} title="No workouts in this range" body="Add a workout below." />
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Log steps" />
          <StepsEntryForm today={a.range.to} />
        </Card>
        <Card>
          <CardHeader title="Add a workout" />
          <WorkoutEntryForm today={a.range.to} />
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Workouts" subtitle={`In the last ${range} days`} />
          <EntryList
            kind="workout"
            empty="No workouts in this range."
            rows={a.workouts.slice(0, 40).map((w) => ({
              id: w.id,
              date: w.log_date,
              primary: `${w.workout_type} · ${w.duration_minutes} min`,
              secondary: w.intensity ? `${intensity[w.intensity] ?? w.intensity} intensity` : null,
            }))}
          />
        </Card>
        <Card>
          <CardHeader title="Step entries" subtitle="The highest count of each day is used" />
          <EntryList
            kind="metric"
            empty="No step entries in this range."
            rows={a.stepEntries.slice(0, 40).map((m) => ({ id: m.id, date: m.log_date, primary: `${Number(m.value).toLocaleString()} steps` }))}
          />
        </Card>
      </div>
    </div>
  );
}
