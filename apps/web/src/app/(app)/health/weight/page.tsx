import type { Metadata } from "next";
import { Scale } from "lucide-react";
import { BMI_DISCLAIMER, bmiBand, formatWeight, kgToLb, parseTrendRange } from "@lifeos/business-logic";
import { getWeightHistory } from "@lifeos/database";
import { requireProfile } from "@/lib/auth";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader, RangeTabs } from "@/components/health/range-tabs";
import { Stat, StatGrid } from "@/components/health/stat";
import { TrendChart } from "@/components/health/trend-chart";
import { WeightEntryForm } from "@/components/health/entry-forms";
import { EntryList } from "@/components/health/entry-list";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Weight" };

export default async function WeightPage({ searchParams }: PageProps<"/health/weight">) {
  const { supabase, profile } = await requireProfile();
  const range = parseTrendRange((await searchParams).range);
  const w = await getWeightHistory(supabase, range);
  const units = profile.unit_system as "metric" | "imperial";
  const imperial = units === "imperial";
  const unit = imperial ? "lb" : "kg";
  const conv = (kg: number) => Math.round((imperial ? kgToLb(kg) : kg) * 10) / 10;
  const signed = (kg: number) => `${kg > 0 ? "+" : ""}${conv(kg).toFixed(1)} ${unit}`;
  const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const hasData = w.stats.loggedDays > 0;
  const lo = w.stats.min === null ? 0 : Math.floor(conv(w.stats.min) - 1);
  const hi = w.stats.max === null ? 0 : Math.ceil(conv(w.stats.max) + 1);

  return (
    <div className="space-y-5 lo-fade-in">
      <PageHeader title="Weight" subtitle="Every measurement you've logged, with a 7-day average to smooth daily swings.">
        <RangeTabs basePath="/health/weight" current={range} />
      </PageHeader>

      <StatGrid>
        <Stat label="Latest" value={w.latest ? formatWeight(w.latest.kg, units) : null} sub={w.latest ? `on ${day(w.latest.date)}` : "No measurements yet"} />
        <Stat
          label={`Change, last ${range} days`}
          value={w.change ? signed(w.change.changeKg) : null}
          sub={w.change ? `${day(w.change.firstDate)} → ${day(w.change.latestDate)}` : "Needs two days with a measurement"}
        />
        <Stat
          label="Average per week"
          value={w.change?.perWeekKg != null ? signed(w.change.perWeekKg) : null}
          sub={w.change?.perWeekKg != null ? "Between first and latest" : "Needs a week of measurements"}
        />
        <Stat
          label="BMI"
          value={w.latest?.bmi ? w.latest.bmi.toFixed(1) : null}
          sub={w.latest?.bmi ? <span title={BMI_DISCLAIMER}>Screening only · {bmiBand(w.latest.bmi).label}</span> : w.heightCm ? "Log a weight" : "Add height in Settings"}
        />
      </StatGrid>

      <Card>
        <CardHeader icon={<Scale size={16} />} title="Weight trend" subtitle={`Last ${range} days · dots are measurements, the line is the 7-day average`} />
        {hasData ? (
          <TrendChart
            data={w.daily.map((p, i) => ({
              date: p.date,
              value: p.value === null ? null : conv(p.value),
              trend: w.trend[i]?.value == null ? null : conv(w.trend[i]!.value!),
            }))}
            kind="line"
            color="var(--color-activity)"
            format="decimal1"
            unit={unit}
            domain={[lo, hi]}
            valueName="Measured"
            trendName="7-day average"
            label={`Line chart of weight for the last ${range} days`}
          />
        ) : (
          <EmptyState icon={<Scale size={22} />} title="No weight logged in this range" body="Add a measurement below to start your trend." />
        )}
        <p className="mt-3 text-caption text-text-subtle">{BMI_DISCLAIMER}</p>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Add a measurement" />
          <WeightEntryForm units={units} today={w.range.to} />
        </Card>
        <Card>
          <CardHeader title="Measurements" subtitle="Delete an entry that was a mistake, then add it again" />
          <EntryList
            kind="weight"
            empty="No measurements in this range."
            rows={w.entries.slice(0, 40).map((e) => ({
              id: e.id,
              date: e.log_date,
              primary: formatWeight(e.value, units),
              secondary: e.source === "manual" ? null : e.source,
            }))}
          />
        </Card>
      </div>
    </div>
  );
}
