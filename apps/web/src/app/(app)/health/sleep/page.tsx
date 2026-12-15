import type { Metadata } from "next";
import { Moon } from "lucide-react";
import { clockFromMinutesAfter6pm, formatDuration, parseTrendRange } from "@lifeos/business-logic";
import { getSleepHistory } from "@lifeos/database";
import { requireProfile } from "@/lib/auth";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader, RangeTabs } from "@/components/health/range-tabs";
import { Stat, StatGrid } from "@/components/health/stat";
import { TrendChart } from "@/components/health/trend-chart";
import { SleepEntryForm } from "@/components/health/entry-forms";
import { EntryList } from "@/components/health/entry-list";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Sleep" };

function clock(minutesAfterMidnight: number) {
  const m = Math.round(minutesAfterMidnight) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

export default async function SleepPage({ searchParams }: PageProps<"/health/sleep">) {
  const { supabase } = await requireProfile();
  const range = parseTrendRange((await searchParams).range);
  const s = await getSleepHistory(supabase, range);
  const hasData = s.stats.loggedDays > 0;

  return (
    <div className="space-y-5 lo-fade-in">
      <PageHeader title="Sleep" subtitle="Nightly duration, timing and quality from your own entries.">
        <RangeTabs basePath="/health/sleep" current={range} />
      </PageHeader>

      <StatGrid>
        <Stat
          label="Average sleep"
          value={s.stats.average === null ? null : formatDuration(Math.round(s.stats.average))}
          sub={hasData ? `${s.stats.loggedDays} of ${s.stats.totalDays} nights logged` : "No nights logged yet"}
        />
        <Stat
          label="Nights on target"
          value={s.target && s.target.logged ? `${s.target.met} / ${s.target.logged}` : null}
          sub={s.targetMinutes ? `Target ${formatDuration(s.targetMinutes)}` : "Set a target in Settings"}
        />
        <Stat
          label="Typical schedule"
          value={s.averageBedtime === null || s.averageWakeTime === null ? null : `${clockFromMinutesAfter6pm(s.averageBedtime)} → ${clock(s.averageWakeTime)}`}
          sub="Average bedtime and wake time"
        />
        <Stat
          label="Consistency"
          value={s.consistency === null ? null : `${s.consistency}/100`}
          sub={s.consistency === null ? "Needs 3 or more nights" : s.averageQuality !== null ? `Avg quality ${s.averageQuality.toFixed(1)}/5` : "From bedtime regularity"}
        />
      </StatGrid>

      <Card>
        <CardHeader icon={<Moon size={16} />} title="Sleep duration" subtitle={`Last ${range} days · nights without an entry are left blank`} />
        {hasData ? (
          <TrendChart
            data={s.duration}
            kind="bar"
            color="var(--color-sleep)"
            format="duration"
            target={s.targetMinutes}
            valueName="Sleep"
            label={`Bar chart of nightly sleep for the last ${range} days`}
          />
        ) : (
          <EmptyState icon={<Moon size={22} />} title="No sleep logged in this range" body="Add last night below and your chart starts here." />
        )}
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Log sleep" subtitle="For last night or an earlier night" />
          <SleepEntryForm today={s.range.to} />
        </Card>
        <Card>
          <CardHeader title="Entries" subtitle={`In the last ${range} days`} />
          <EntryList
            kind="sleep"
            empty="No entries in this range."
            rows={s.entries.slice(0, 40).map((e) => ({
              id: e.id,
              date: e.sleep_date,
              primary: e.duration_minutes === null ? "Sleep" : formatDuration(e.duration_minutes),
              secondary: [e.quality ? `Quality ${e.quality}/5` : null, e.is_nap ? "Nap" : null, e.notes].filter(Boolean).join(" · ") || null,
            }))}
          />
        </Card>
      </div>
    </div>
  );
}
