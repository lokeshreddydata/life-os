import type { Metadata } from "next";
import Link from "next/link";
import { BarChart3, Download, FileText } from "lucide-react";
import { changeTone, formatMetricChange, formatMetricValue, localDate, resolveAnalyticsRange } from "@lifeos/business-logic";
import { getAnalytics } from "@lifeos/database";
import { requireProfile } from "@/lib/auth";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/health/range-tabs";
import { TrendChart } from "@/components/health/trend-chart";
import { AnalyticsRangePicker } from "@/components/analytics/range-picker";
import { METRIC_STYLE, chartPoints } from "@/components/analytics/metric-style";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Analytics" };

const fmtDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export default async function AnalyticsPage({ searchParams }: PageProps<"/analytics">) {
  const { supabase, profile } = await requireProfile();
  const sp = await searchParams;
  const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);
  const today = localDate(profile.timezone);
  const { range, error } = resolveAnalyticsRange({ range: str(sp.range), from: str(sp.from), to: str(sp.to) }, today);
  const data = await getAnalytics(supabase, range);
  const units = profile.unit_system === "imperial" ? "imperial" : "metric";
  const withData = data.metrics.filter((m) => m.stats.loggedDays > 0);
  const without = data.metrics.filter((m) => m.stats.loggedDays === 0);

  return (
    <div className="space-y-5 lo-fade-in">
      <PageHeader
        title="Analytics"
        subtitle={`${fmtDate(range.from)} – ${fmtDate(range.to)}, compared with the ${range.days} days before. Averages use logged days only.`}
      >
        <AnalyticsRangePicker range={range} today={today} />
      </PageHeader>

      {error ? (
        <p role="alert" className="rounded-xl border border-warning/40 bg-warning/10 px-4 py-2.5 text-[13px]">
          {error} Showing the last 30 days instead.
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Link href="/analytics/reports" className="inline-flex h-9 items-center gap-2 rounded-xl border border-border bg-surface px-3 text-[13px] font-medium hover:bg-surface-2">
          <FileText size={15} /> Weekly and monthly reports
        </Link>
        <a
          href={`/api/export/csv?from=${range.from}&to=${range.to}`}
          className="inline-flex h-9 items-center gap-2 rounded-xl border border-border bg-surface px-3 text-[13px] font-medium hover:bg-surface-2"
        >
          <Download size={15} /> Download CSV
        </a>
      </div>

      {withData.length === 0 ? (
        <Card>
          <EmptyState
            icon={<BarChart3 size={28} />}
            title="Nothing logged in this range yet"
            body="Charts appear here once you log sleep, water, habits, meals or anything else. Missing days are never counted as zero."
            action={<Link href="/dashboard" className="text-[13px] font-medium text-accent">Go to today</Link>}
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {withData.map((m) => {
            const style = METRIC_STYLE[m.key]!;
            const chart = chartPoints(m.key, m.chart, units);
            const tone = changeTone(m.comparison, m.direction);
            const change = formatMetricChange(m.unit, m.comparison.change, units);
            return (
              <Card key={m.key} aria-label={`${m.label} analytics`}>
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-[15px] font-semibold tracking-tight">{m.label}</h2>
                    <p className="text-caption text-text-muted">
                      {m.stats.loggedDays} of {m.stats.totalDays} days logged
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[20px] font-semibold tracking-tight">{formatMetricValue(m.unit, m.stats.average!, units)}</p>
                    <p className="text-caption text-text-subtle">
                      {m.key === "weight" ? "average" : "daily average"}
                      {change ? (
                        <>
                          {" · "}
                          <span className={cn(tone === "better" && "text-success", tone === "worse" && "text-warning")}>{change}</span> vs before
                        </>
                      ) : (
                        " · no earlier data to compare"
                      )}
                    </p>
                  </div>
                </div>
                <TrendChart
                  data={chart.points}
                  kind={style.kind}
                  color={style.color}
                  format={style.format}
                  unit={chart.unit}
                  domain={chart.domain}
                  valueName={m.label}
                  label={`${m.label} from ${fmtDate(range.from)} to ${fmtDate(range.to)}`}
                  height={160}
                  bucket={range.bucket}
                />
                <p className="mt-2 text-caption text-text-subtle">
                  {m.stats.min !== null && m.stats.max !== null && m.stats.loggedDays > 1
                    ? `Range ${formatMetricValue(m.unit, m.stats.min, units)} – ${formatMetricValue(m.unit, m.stats.max, units)}`
                    : "One logged day"}
                  {range.bucket !== "day" ? ` · each point is a ${range.bucket}ly average` : ""}
                </p>
              </Card>
            );
          })}
        </div>
      )}

      {without.length && withData.length ? (
        <Card>
          <h2 className="mb-2 text-[15px] font-semibold tracking-tight">No data in this range</h2>
          <div className="flex flex-wrap gap-2">
            {without.map((m) => (
              <Link key={m.key} href={METRIC_STYLE[m.key]!.href} className="rounded-full border border-border px-3 py-1 text-[13px] text-text-muted hover:text-text">
                {m.label}
              </Link>
            ))}
          </div>
        </Card>
      ) : null}
    </div>
  );
}
