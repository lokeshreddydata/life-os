import type { Metadata } from "next";
import Link from "next/link";
import { Ruler } from "lucide-react";
import {
  BODY_MEASUREMENT_LABELS,
  cmToIn,
  formatBodyMeasurement,
  isBodyMeasurement,
  parseTrendRange,
  type BodyMeasurement,
} from "@lifeos/business-logic";
import { getBodyHistory } from "@lifeos/database";
import { requireProfile } from "@/lib/auth";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader, RangeTabs } from "@/components/health/range-tabs";
import { TrendChart } from "@/components/health/trend-chart";
import { BodyMeasurementForm } from "@/components/health/entry-forms";
import { EntryList } from "@/components/health/entry-list";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Body measurements" };

export default async function BodyPage({ searchParams }: PageProps<"/health/body">) {
  const { supabase, profile } = await requireProfile();
  const sp = await searchParams;
  const range = parseTrendRange(sp.range);
  const b = await getBodyHistory(supabase, range);
  const units = profile.unit_system as "metric" | "imperial";
  const withData = b.measurements.filter((m) => m.latest);
  const selected: BodyMeasurement = isBodyMeasurement(sp.type) ? sp.type : (withData[0]?.type ?? "waist_cm");
  const current = b.measurements.find((m) => m.type === selected)!;
  const display = (type: BodyMeasurement, v: number) => (type === "body_fat_pct" || units === "metric" ? v : cmToIn(v));
  const unit = selected === "body_fat_pct" ? "%" : units === "metric" ? "cm" : "in";
  const values = current.daily.map((p) => p.value).filter((v): v is number => v !== null).map((v) => display(selected, v));
  const lo = values.length ? Math.floor(Math.min(...values) - 2) : 0;
  const hi = values.length ? Math.ceil(Math.max(...values) + 2) : 0;

  return (
    <div className="space-y-5 lo-fade-in">
      <PageHeader title="Body measurements" subtitle="Circumferences and body fat over time. Every measurement is kept.">
        <RangeTabs basePath="/health/body" query={`type=${selected}`} current={range} />
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {b.measurements.map((m) => (
          <Link
            key={m.type}
            href={`/health/body?type=${m.type}&range=${range}`}
            scroll={false}
            aria-current={m.type === selected ? "page" : undefined}
            className={cn(
              "min-w-0 rounded-xl px-3.5 py-3 transition-colors",
              m.type === selected ? "bg-accent/10 ring-2 ring-accent" : "bg-surface-2/60 hover:bg-surface-2",
            )}
          >
            <p className="text-caption text-text-muted">{BODY_MEASUREMENT_LABELS[m.type]}</p>
            <p className="mt-0.5 truncate text-[17px] font-semibold tracking-tight">
              {m.latest ? formatBodyMeasurement(m.type, m.latest.value, units) : <span className="text-text-subtle">—</span>}
            </p>
            <p className="truncate text-caption text-text-subtle">
              {m.change !== null
                ? `${m.change > 0 ? "+" : ""}${display(m.type, m.change).toFixed(1)}${m.type === "body_fat_pct" ? " pts" : ` ${units === "metric" ? "cm" : "in"}`}`
                : m.latest
                  ? "Latest"
                  : "Not measured"}
            </p>
          </Link>
        ))}
      </div>

      <Card>
        <CardHeader icon={<Ruler size={16} />} title={BODY_MEASUREMENT_LABELS[selected]} subtitle={`Last ${range} days`} />
        {values.length ? (
          <TrendChart
            data={current.daily.map((p) => ({ date: p.date, value: p.value === null ? null : Math.round(display(selected, p.value) * 10) / 10 }))}
            kind="line"
            color="var(--color-personal)"
            format="decimal1"
            unit={unit}
            domain={[lo, hi]}
            valueName={BODY_MEASUREMENT_LABELS[selected]}
            label={`Line chart of ${BODY_MEASUREMENT_LABELS[selected].toLowerCase()} for the last ${range} days`}
          />
        ) : (
          <EmptyState icon={<Ruler size={22} />} title={`No ${BODY_MEASUREMENT_LABELS[selected].toLowerCase()} measurements in this range`} body="Add one below." />
        )}
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Add a measurement" />
          <BodyMeasurementForm key={selected} units={units} today={b.range.to} initialType={selected} />
        </Card>
        <Card>
          <CardHeader title="Measurements" subtitle={`In the last ${range} days`} />
          <EntryList
            kind="metric"
            empty="No measurements in this range."
            rows={b.entries.slice(0, 60).map((e) => ({
              id: e.id,
              date: e.log_date,
              primary: `${BODY_MEASUREMENT_LABELS[e.metric_type as BodyMeasurement]} · ${formatBodyMeasurement(e.metric_type as BodyMeasurement, Number(e.value), units)}`,
            }))}
          />
        </Card>
      </div>
    </div>
  );
}
