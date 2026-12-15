import type { Metadata } from "next";
import { HeartPulse } from "lucide-react";
import { bloodPressureAlert, parseTrendRange, restingHeartRateAlert, VITALS_DISCLAIMER } from "@lifeos/business-logic";
import { getVitalsHistory } from "@lifeos/database";
import { requireProfile } from "@/lib/auth";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader, RangeTabs } from "@/components/health/range-tabs";
import { Stat, StatGrid } from "@/components/health/stat";
import { TrendChart } from "@/components/health/trend-chart";
import { BloodPressureForm, HeartRateForm, VitalsAlertNote } from "@/components/health/entry-forms";
import { EntryList } from "@/components/health/entry-list";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Vitals" };

const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export default async function VitalsPage({ searchParams }: PageProps<"/health/vitals">) {
  const { supabase } = await requireProfile();
  const range = parseTrendRange((await searchParams).range);
  const v = await getVitalsHistory(supabase, range);
  const bp = v.latestBloodPressure;
  const hr = v.latestHeartRate;
  // Safety prompts only for the latest reading, and only if it is recent.
  const recent = (d: string) => d >= v.range.from && v.range.to >= d && (Date.parse(v.range.to) - Date.parse(d)) / 86_400_000 <= 2;
  const bpAlert = bp && bp.value_secondary !== null && recent(bp.log_date) ? bloodPressureAlert(Number(bp.value), Number(bp.value_secondary)) : null;
  const hrAlert = hr && recent(hr.log_date) ? restingHeartRateAlert(Number(hr.value)) : null;
  const hrCount = v.entries.filter((e) => e.metric_type === "resting_heart_rate_bpm").length;
  const round = (n: number | null) => (n === null ? null : Math.round(n));
  const hrLo = v.heartRateStats.min === null ? 40 : Math.max(20, Math.floor(v.heartRateStats.min - 5));
  const hrHi = v.heartRateStats.max === null ? 100 : Math.ceil(v.heartRateStats.max + 5);
  const bpLo = v.diastolicStats.min === null ? 40 : Math.max(20, Math.floor(v.diastolicStats.min - 10));
  const bpHi = v.systolicStats.max === null ? 160 : Math.ceil(v.systolicStats.max + 10);

  return (
    <div className="space-y-5 lo-fade-in">
      <PageHeader title="Vitals" subtitle="Resting heart rate and blood pressure readings you've taken.">
        <RangeTabs basePath="/health/vitals" current={range} />
      </PageHeader>

      {bpAlert ? <VitalsAlertNote alert={bpAlert} /> : null}
      {hrAlert ? <VitalsAlertNote alert={hrAlert} /> : null}

      <StatGrid>
        <Stat label="Latest blood pressure" value={bp && bp.value_secondary !== null ? `${Math.round(Number(bp.value))}/${Math.round(Number(bp.value_secondary))}` : null} sub={bp ? `mmHg · ${day(bp.log_date)}` : "No readings yet"} />
        <Stat
          label="Average blood pressure"
          value={v.systolicStats.average === null ? null : `${round(v.systolicStats.average)}/${round(v.diastolicStats.average)}`}
          sub={v.systolicStats.loggedDays ? `${v.systolicStats.loggedDays} ${v.systolicStats.loggedDays === 1 ? "day" : "days"} with readings` : `Last ${range} days`}
        />
        <Stat label="Latest resting heart rate" value={hr ? `${Math.round(Number(hr.value))} bpm` : null} sub={hr ? day(hr.log_date) : "No readings yet"} />
        <Stat
          label="Average resting heart rate"
          value={v.heartRateStats.average === null ? null : `${round(v.heartRateStats.average)} bpm`}
          sub={hrCount ? `From ${hrCount} ${hrCount === 1 ? "reading" : "readings"}` : `Last ${range} days`}
        />
      </StatGrid>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader icon={<HeartPulse size={16} />} title="Blood pressure" subtitle="Daily average · systolic and diastolic" />
          {v.systolicStats.loggedDays ? (
            <TrendChart
              data={v.systolic.map((p, i) => ({ date: p.date, value: p.value === null ? null : Math.round(p.value), trend: v.diastolic[i]?.value == null ? null : Math.round(v.diastolic[i]!.value!) }))}
              kind="line"
              color="var(--color-danger)"
              trendColor="var(--color-accent)"
              format="integer"
              unit="mmHg"
              domain={[bpLo, bpHi]}
              valueName="Systolic"
              trendName="Diastolic"
              label={`Line chart of blood pressure for the last ${range} days`}
              height={220}
            />
          ) : (
            <EmptyState icon={<HeartPulse size={22} />} title="No blood pressure readings in this range" />
          )}
        </Card>
        <Card>
          <CardHeader icon={<HeartPulse size={16} />} title="Resting heart rate" subtitle="Daily average" />
          {v.heartRateStats.loggedDays ? (
            <TrendChart
              data={v.heartRate.map((p) => ({ date: p.date, value: p.value === null ? null : Math.round(p.value) }))}
              kind="line"
              color="var(--color-mental)"
              format="integer"
              unit="bpm"
              domain={[hrLo, hrHi]}
              valueName="Resting HR"
              label={`Line chart of resting heart rate for the last ${range} days`}
              height={220}
            />
          ) : (
            <EmptyState icon={<HeartPulse size={22} />} title="No heart rate readings in this range" />
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Add blood pressure" />
          <BloodPressureForm today={v.range.to} />
        </Card>
        <Card>
          <CardHeader title="Add resting heart rate" />
          <HeartRateForm today={v.range.to} />
        </Card>
      </div>

      <Card>
        <CardHeader title="Readings" subtitle={`In the last ${range} days`} />
        <EntryList
          kind="metric"
          empty="No readings in this range."
          rows={v.entries.slice(0, 60).map((e) => ({
            id: e.id,
            date: e.log_date,
            primary:
              e.metric_type === "blood_pressure_mmhg"
                ? `${Math.round(Number(e.value))}/${Math.round(Number(e.value_secondary))} mmHg`
                : `${Math.round(Number(e.value))} bpm resting`,
            secondary: e.note,
          }))}
        />
      </Card>

      <p className="pb-2 text-caption text-text-subtle">{VITALS_DISCLAIMER}</p>
    </div>
  );
}
