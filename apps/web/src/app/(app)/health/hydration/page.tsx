import type { Metadata } from "next";
import { Droplets } from "lucide-react";
import { formatVolume, mlToFlOz, parseTrendRange } from "@lifeos/business-logic";
import { getWaterHistory } from "@lifeos/database";
import { requireProfile } from "@/lib/auth";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader, RangeTabs } from "@/components/health/range-tabs";
import { Stat, StatGrid } from "@/components/health/stat";
import { TrendChart } from "@/components/health/trend-chart";
import { WaterEntryForm } from "@/components/health/entry-forms";
import { EntryList } from "@/components/health/entry-list";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Hydration" };

export default async function HydrationPage({ searchParams }: PageProps<"/health/hydration">) {
  const { supabase, profile } = await requireProfile();
  const range = parseTrendRange((await searchParams).range);
  const w = await getWaterHistory(supabase, range);
  const units = profile.unit_system as "metric" | "imperial";
  const imperial = units === "imperial";
  const toDisplay = (ml: number) => (imperial ? Math.round(mlToFlOz(ml)) : ml);
  const hasData = w.stats.loggedDays > 0;

  return (
    <div className="space-y-5 lo-fade-in">
      <PageHeader title="Hydration" subtitle="Water you've logged, day by day.">
        <RangeTabs basePath="/health/hydration" current={range} />
      </PageHeader>

      <StatGrid>
        <Stat
          label="Today"
          value={w.todayTotalMl === null ? null : formatVolume(w.todayTotalMl, units)}
          sub={w.targetMl ? `of ${formatVolume(w.targetMl, units)}` : "No target set"}
        />
        <Stat
          label="Daily average"
          value={w.stats.average === null ? null : formatVolume(Math.round(w.stats.average), units)}
          sub={hasData ? `Across ${w.stats.loggedDays} logged ${w.stats.loggedDays === 1 ? "day" : "days"}` : "No days logged yet"}
        />
        <Stat
          label="Days on target"
          value={w.target && w.target.logged ? `${w.target.met} / ${w.target.logged}` : null}
          sub={w.targetMl ? "Among logged days" : "Set a target in Settings"}
        />
        <Stat label="Days logged" value={`${w.stats.loggedDays} / ${w.stats.totalDays}`} sub={`Last ${range} days`} />
      </StatGrid>

      <Card>
        <CardHeader icon={<Droplets size={16} />} title="Daily water" subtitle={`Last ${range} days · days without an entry are left blank`} />
        {hasData ? (
          <TrendChart
            data={w.daily.map((p) => ({ date: p.date, value: p.value === null ? null : toDisplay(p.value) }))}
            kind="bar"
            color="var(--color-water)"
            format="integer"
            unit={imperial ? "fl oz" : "ml"}
            target={w.targetMl ? toDisplay(w.targetMl) : null}
            valueName="Water"
            label={`Bar chart of daily water intake for the last ${range} days`}
          />
        ) : (
          <EmptyState icon={<Droplets size={22} />} title="No water logged in this range" body="Use the quick buttons below to start." />
        )}
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Add water" subtitle="Quick buttons add to today" />
          <WaterEntryForm units={units} today={w.range.to} />
        </Card>
        <Card>
          <CardHeader title="Entries" subtitle={`In the last ${range} days`} />
          <EntryList
            kind="water"
            empty="No entries in this range."
            rows={w.entries.slice(0, 40).map((e) => ({
              id: e.id,
              date: e.log_date,
              primary: formatVolume(e.amount_ml, units),
              secondary: new Date(e.logged_at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: profile.timezone }),
            }))}
          />
        </Card>
      </div>
    </div>
  );
}
