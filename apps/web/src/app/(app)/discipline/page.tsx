import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { disciplineSafetyNote } from "@lifeos/business-logic";
import { getDisciplineOverview } from "@lifeos/database";
import { deleteDisciplineLogAction, deleteTrackerAction } from "@/actions/lifestyle";
import { requireProfile } from "@/lib/auth";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/health/range-tabs";
import { Stat } from "@/components/health/stat";
import { TrendChart } from "@/components/health/trend-chart";
import { DisciplineLogForm, TrackerForm } from "@/components/lifestyle/forms";
import { ConfirmDelete } from "@/components/lifestyle/confirm-delete";
import { TrackerToggle } from "@/components/lifestyle/tracker-toggle";

export const metadata: Metadata = { title: "Discipline" };

const MODE_LABEL: Record<string, string> = { reduce: "Cutting down", abstain: "Stopping", track: "Tracking" };
const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export default async function DisciplinePage() {
  const { supabase } = await requireProfile();
  const { range, trackers } = await getDisciplineOverview(supabase, 30);
  const active = trackers.filter((t) => t.tracker.is_active);
  const paused = trackers.filter((t) => !t.tracker.is_active);

  return (
    <div className="space-y-5 lo-fade-in">
      <PageHeader title="Discipline" subtitle="Cut down, stop, or simply notice. Setbacks are part of change, and your progress still counts." />

      {active.length === 0 ? (
        <EmptyState icon={<ShieldCheck size={24} />} title="No trackers yet" body="Create one below for anything you'd like to cut down on or stop, from screen time to alcohol." />
      ) : null}

      {active.map((v) => {
        const t = v.tracker;
        const unit = t.unit;
        const note = disciplineSafetyNote(t.category);
        const lastSetback = v.recent.find((l) => l.is_relapse);
        return (
          <Card key={t.id}>
            <CardHeader
              icon={<ShieldCheck size={16} />}
              title={t.name}
              subtitle={`${MODE_LABEL[t.goal_mode]}${t.goal_mode === "reduce" && t.daily_limit !== null ? ` · limit ${Number(t.daily_limit)} ${unit} a day` : ""} · since ${day(t.started_on)}`}
              action={<TrackerToggle id={t.id} active />}
            />
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat
                label={t.goal_mode === "abstain" ? "Days without" : "Days on track"}
                value={v.streak === null ? null : `${v.streak}`}
                sub={t.goal_mode === "reduce" ? "Logged days in a row within the limit" : t.goal_mode === "abstain" ? "Counting today" : "No target"}
              />
              <Stat label={t.goal_mode === "abstain" ? "Longest run" : "Today"} value={t.goal_mode === "abstain" ? (v.longest === null ? null : `${v.longest} days`) : v.todayTotal === null ? null : `${v.todayTotal} ${unit}`} sub={t.goal_mode === "abstain" ? "Since you started" : v.todayTotal === null ? "Not logged yet" : undefined} />
              <Stat label="Good days" value={v.goodDays?.logged ? `${v.goodDays.met} / ${v.goodDays.logged}` : null} sub={v.goodDays ? "Of logged days, last 30" : "No target"} />
              <Stat
                label="Last 7 days"
                value={v.weekly.at(-1)?.total === null || v.weekly.at(-1) === undefined ? null : `${v.weekly.at(-1)!.total} ${unit}`}
                sub={(() => {
                  const prev = v.weekly.at(-2)?.total;
                  const cur = v.weekly.at(-1)?.total;
                  if (prev == null || cur == null) return "Total logged";
                  if (cur < prev) return `Down from ${prev} the 7 days before`;
                  if (cur > prev) return `Up from ${prev} the 7 days before`;
                  return "Same as the 7 days before";
                })()}
              />
            </div>
            {lastSetback ? (
              <p className="mt-3 rounded-xl bg-surface-2/60 px-3.5 py-2.5 text-[13px] text-text-muted">
                Last setback on {day(lastSetback.log_date)}. One day doesn&apos;t undo the work you&apos;ve put in.
              </p>
            ) : null}
            {v.daily.some((p) => p.value !== null) ? (
              <div className="mt-4">
                <TrendChart
                  data={v.daily}
                  kind="bar"
                  color="var(--color-accent)"
                  format="number"
                  unit={unit}
                  target={t.goal_mode === "reduce" && t.daily_limit !== null ? Number(t.daily_limit) : null}
                  targetLabel="Limit"
                  valueName={t.name}
                  label={`Daily ${t.name} for the last 30 days`}
                  height={160}
                />
              </div>
            ) : null}
            <div className="mt-4 border-t border-border pt-4">
              <DisciplineLogForm trackerId={t.id} unit={unit} mode={t.goal_mode} today={range.to} />
            </div>
            {v.recent.length ? (
              <ul className="mt-3 divide-y divide-border">
                {v.recent.slice(0, 6).map((l) => (
                  <li key={l.id} className="flex items-center gap-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-[13.5px] font-medium">
                        {Number(l.quantity)} {unit} {l.is_relapse ? <Badge tone="warning" className="ml-1">Setback</Badge> : null}
                      </p>
                      <p className="truncate text-caption text-text-muted">
                        {day(l.log_date)}
                        {l.context_note ? ` · ${l.context_note}` : ""}
                      </p>
                    </div>
                    <ConfirmDelete action={deleteDisciplineLogAction.bind(null, l.id)} label={`Delete entry from ${l.log_date}`} />
                  </li>
                ))}
              </ul>
            ) : null}
            {note ? <p className="mt-3 text-caption text-text-subtle">{note}</p> : null}
          </Card>
        );
      })}

      <Card>
        <CardHeader title="New tracker" subtitle="Everything here is private to you." />
        <TrackerForm today={range.to} />
      </Card>

      {paused.length ? (
        <Card>
          <CardHeader title="Paused" />
          <ul className="divide-y divide-border">
            {paused.map(({ tracker: t }) => (
              <li key={t.id} className="flex items-center gap-3 py-2.5">
                <p className="flex-1 text-[14px]">{t.name}</p>
                <TrackerToggle id={t.id} active={false} />
                <ConfirmDelete action={deleteTrackerAction.bind(null, t.id)} label={`Delete ${t.name}`} text="Delete with history" />
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <p className="pb-2 text-caption text-text-subtle">
        If you&apos;re struggling with alcohol or drugs, a doctor or a local support service can help you make a safe plan. LIFEOS doesn&apos;t give withdrawal or detox advice.
      </p>
    </div>
  );
}
