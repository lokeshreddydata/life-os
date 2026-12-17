import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Download, FileDown, Sparkles } from "lucide-react";
import { addDays, changeTone, formatMetricChange, formatMetricValue, isISODate, localDate } from "@lifeos/business-logic";
import { getPeriodReport } from "@lifeos/database";
import { requireProfile } from "@/lib/auth";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/health/range-tabs";
import { PrintButton } from "@/components/analytics/print-button";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Reports" };

const fmtDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const monthName = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

export default async function ReportsPage({ searchParams }: PageProps<"/analytics/reports">) {
  const { supabase, profile } = await requireProfile();
  const sp = await searchParams;
  const period = sp.period === "month" ? "month" : "week";
  const date = typeof sp.date === "string" && isISODate(sp.date) ? sp.date : undefined;
  const r = await getPeriodReport(supabase, period, date);
  const today = localDate(profile.timezone);
  const units = profile.unit_system === "imperial" ? "imperial" : "metric";
  const link = (p: string, d?: string) => `/analytics/reports?${new URLSearchParams({ period: p, ...(d ? { date: d } : {}) })}`;
  const prevDate = addDays(r.from, -1);
  const nextDate = r.inProgress ? null : addDays(r.to, 1) <= today ? addDays(r.to, 1) : null;
  const title = period === "week" ? `Week of ${fmtDate(r.from)}` : monthName(r.from);

  return (
    <div className="space-y-5 lo-fade-in">
      <PageHeader title="Reports" subtitle="A look back at your week or month, compared with the one before.">
        <nav aria-label="Report period" className="inline-flex rounded-xl border border-border bg-surface p-1 print:hidden">
          {(["week", "month"] as const).map((p) => (
            <Link
              key={p}
              href={link(p)}
              aria-current={p === period ? "page" : undefined}
              className={cn("rounded-lg px-3 py-1.5 text-[13px] font-medium", p === period ? "bg-accent text-accent-fg" : "text-text-muted hover:text-text")}
            >
              {p === "week" ? "Weekly" : "Monthly"}
            </Link>
          ))}
        </nav>
      </PageHeader>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link href={link(period, prevDate)} aria-label={`Previous ${period}`} className="flex h-9 w-9 items-center justify-center rounded-xl border border-border hover:bg-surface-2 print:hidden">
            <ChevronLeft size={16} />
          </Link>
          <div>
            <h2 className="text-[17px] font-semibold tracking-tight">{title}</h2>
            <p className="text-caption text-text-muted">
              {fmtDate(r.from)} – {fmtDate(r.to)}
              {r.inProgress ? " · in progress" : ""}
            </p>
          </div>
          {nextDate ? (
            <Link href={link(period, nextDate)} aria-label={`Next ${period}`} className="flex h-9 w-9 items-center justify-center rounded-xl border border-border hover:bg-surface-2 print:hidden">
              <ChevronRight size={16} />
            </Link>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <a href={`/api/export/report?period=${period}&date=${r.from}`} className="inline-flex h-9 items-center gap-2 rounded-xl bg-accent px-3 text-[13px] font-medium text-accent-fg hover:opacity-90">
            <FileDown size={15} /> Download PDF
          </a>
          <a href={`/api/export/csv?from=${r.from}&to=${r.to}`} className="inline-flex h-9 items-center gap-2 rounded-xl border border-border bg-surface px-3 text-[13px] font-medium hover:bg-surface-2">
            <Download size={15} /> CSV
          </a>
          <PrintButton />
        </div>
      </div>

      <Card>
        <CardHeader icon={<Sparkles size={16} />} title="Highlights" subtitle="Rule-based from your own logs" />
        <ul className="space-y-1.5 text-[14px]">
          {r.highlights.map((h) => (
            <li key={h} className="flex gap-2">
              <span className="text-accent">•</span>
              {h}
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <CardHeader title="Your numbers" subtitle={`Daily averages over logged days, vs ${fmtDate(r.previous.from)} – ${fmtDate(r.previous.to)}`} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-[14px]">
            <thead>
              <tr className="border-b border-border text-left text-caption text-text-muted">
                <th className="py-2 font-medium">Metric</th>
                <th className="py-2 font-medium">This {period}</th>
                <th className="py-2 font-medium">Before</th>
                <th className="py-2 font-medium">Change</th>
                <th className="py-2 font-medium">Days logged</th>
              </tr>
            </thead>
            <tbody>
              {r.metrics.map((m) => {
                const tone = changeTone(m.comparison, m.direction);
                return (
                  <tr key={m.key} className="border-b border-border/60 last:border-0">
                    <td className="py-2.5 font-medium">{m.label}</td>
                    <td className={cn("py-2.5", m.stats.average === null && "text-text-subtle")}>
                      {m.stats.average === null ? "Not logged" : formatMetricValue(m.unit, m.stats.average, units)}
                    </td>
                    <td className="py-2.5 text-text-muted">{m.previousStats.average === null ? "—" : formatMetricValue(m.unit, m.previousStats.average, units)}</td>
                    <td className={cn("py-2.5", tone === "better" && "text-success", tone === "worse" && "text-warning")}>
                      {formatMetricChange(m.unit, m.comparison.change, units) ?? "—"}
                    </td>
                    <td className="py-2.5 text-text-muted">
                      {m.stats.loggedDays} of {m.stats.totalDays}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Habits" subtitle="Share of check-ins marked done (skipped days excused)" />
          {r.habits.length ? (
            <ul className="divide-y divide-border">
              {r.habits.map((h) => (
                <li key={h.name} className="flex items-center justify-between py-2 text-[14px]">
                  <span className="font-medium">{h.name}</span>
                  <span className="text-text-muted">{h.rate === null ? "No check-ins" : `${h.rate}% · ${h.done} done`}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-text-muted">
              No habits yet. <Link href="/habits" className="text-accent">Add one</Link>
            </p>
          )}
        </Card>
        <Card>
          <CardHeader title={`Also this ${period}`} />
          <dl className="grid grid-cols-2 gap-3 text-[14px]">
            <div className="rounded-xl bg-surface-2/60 px-3.5 py-3">
              <dt className="text-caption text-text-muted">Workouts</dt>
              <dd className="text-[18px] font-semibold">{r.workouts.count ? `${r.workouts.count} · ${r.workouts.minutes} min` : "None logged"}</dd>
            </div>
            <div className="rounded-xl bg-surface-2/60 px-3.5 py-3">
              <dt className="text-caption text-text-muted">Journal entries</dt>
              <dd className="text-[18px] font-semibold">{r.journalEntries}</dd>
            </div>
            <div className="col-span-2 rounded-xl bg-surface-2/60 px-3.5 py-3">
              <dt className="text-caption text-text-muted">Goals completed</dt>
              <dd className="font-medium">{r.goalsCompleted.length ? r.goalsCompleted.join(", ") : "None this time"}</dd>
            </div>
          </dl>
          {r.disciplineSetbacks ? (
            <p className="mt-3 text-[13px] text-text-muted">
              {r.disciplineSetbacks} {r.disciplineSetbacks === 1 ? "setback was" : "setbacks were"} noted in your discipline trackers. Each day is a fresh start.
            </p>
          ) : null}
        </Card>
      </div>
      <p className="text-caption text-text-subtle">For personal tracking only, not medical advice. Days you didn&apos;t log are not counted as zero.</p>
    </div>
  );
}
