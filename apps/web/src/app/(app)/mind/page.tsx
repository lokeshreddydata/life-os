import type { Metadata } from "next";
import { HeartHandshake, Smile } from "lucide-react";
import { moodLabel, parseTrendRange } from "@lifeos/business-logic";
import { getMoodHistory } from "@lifeos/database";
import { requireProfile } from "@/lib/auth";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader, RangeTabs } from "@/components/health/range-tabs";
import { Stat, StatGrid } from "@/components/health/stat";
import { TrendChart } from "@/components/health/trend-chart";
import { MoodEntryForm } from "@/components/health/entry-forms";
import { EntryList } from "@/components/health/entry-list";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Mental wellness" };

export default async function MindPage({ searchParams }: PageProps<"/mind">) {
  const { supabase } = await requireProfile();
  const range = parseTrendRange((await searchParams).range);
  const m = await getMoodHistory(supabase, range);
  const hasData = m.stats.mood.loggedDays > 0;
  const avg = (v: number | null) => (v === null ? null : `${v.toFixed(1)}/5`);
  // Gentle support note when the most recent check-ins have been consistently low.
  const recent = m.entries.slice(0, 5);
  const lowStretch = recent.length >= 3 && recent.every((e) => e.mood <= 2);
  const hasEnergyOrStress = m.stats.energy.loggedDays > 0 || m.stats.stress.loggedDays > 0;

  return (
    <div className="space-y-5 lo-fade-in">
      <PageHeader title="Mental wellness" subtitle="Daily check-ins on mood, energy and stress. Notes stay private to you.">
        <RangeTabs basePath="/mind" current={range} />
      </PageHeader>

      {lowStretch ? (
        <div className="lo-card flex gap-3 border-mental/30 bg-mental/5 p-5" role="note">
          <HeartHandshake size={20} className="mt-0.5 shrink-0 text-mental" />
          <div className="space-y-1 text-[13.5px]">
            <p className="font-semibold">Your last few check-ins have been low.</p>
            <p className="text-text-muted">
              That happens, and noticing it is useful. Talking with someone you trust, or a doctor or counsellor, can help. If you ever feel unsafe or think you
              might harm yourself, contact your local emergency number or a crisis line right away.
            </p>
          </div>
        </div>
      ) : null}

      <StatGrid>
        <Stat
          label="Average mood"
          value={avg(m.stats.mood.average)}
          sub={m.stats.mood.average === null ? "No check-ins yet" : moodLabel(m.stats.mood.average)}
        />
        <Stat label="Average energy" value={avg(m.stats.energy.average)} sub={m.stats.energy.loggedDays ? `${m.stats.energy.loggedDays} ${m.stats.energy.loggedDays === 1 ? "day" : "days"} rated` : "Not rated yet"} />
        <Stat label="Average stress" value={avg(m.stats.stress.average)} sub={m.stats.stress.loggedDays ? "Lower is calmer" : "Not rated yet"} />
        <Stat
          label="Check-ins"
          value={`${m.stats.mood.loggedDays} / ${m.stats.mood.totalDays}`}
          sub={m.meditationMinutes !== null ? `${m.meditationMinutes} min meditation` : `Last ${range} days`}
        />
      </StatGrid>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader icon={<Smile size={16} />} title="Mood" subtitle={`Last ${range} days, 1 (very low) to 5 (great)`} />
          {hasData ? (
            <TrendChart
              data={m.mood}
              kind="line"
              color="var(--color-mental)"
              format="rating"
              domain={[1, 5]}
              valueName="Mood"
              label={`Line chart of daily mood for the last ${range} days`}
              height={220}
            />
          ) : (
            <EmptyState icon={<Smile size={22} />} title="No check-ins in this range" body="A quick check-in takes a few seconds." />
          )}
        </Card>
        <Card>
          <CardHeader title="Energy and stress" subtitle="Both on a 1 to 5 scale" />
          {hasEnergyOrStress ? (
            <TrendChart
              data={m.energy.map((p, i) => ({ date: p.date, value: p.value, trend: m.stress[i]?.value ?? null }))}
              kind="line"
              color="var(--color-activity)"
              trendColor="var(--color-warning)"
              format="rating"
              domain={[1, 5]}
              valueName="Energy"
              trendName="Stress"
              label={`Line chart of daily energy and stress for the last ${range} days`}
              height={220}
            />
          ) : (
            <EmptyState title="No energy or stress ratings yet" body="They're optional in each check-in." />
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Check in" />
          <MoodEntryForm today={m.range.to} />
        </Card>
        <Card>
          <CardHeader title="Recent check-ins" />
          <EntryList
            kind="mood"
            empty="No check-ins in this range."
            rows={m.entries.slice(0, 40).map((e) => ({
              id: e.id,
              date: e.log_date,
              primary: `${moodLabel(e.mood)} (${e.mood}/5)`,
              secondary: [e.energy ? `Energy ${e.energy}` : null, e.stress ? `Stress ${e.stress}` : null, e.notes].filter(Boolean).join(" · ") || null,
            }))}
          />
        </Card>
      </div>

      <p className="pb-2 text-caption text-text-subtle">LIFEOS tracks how you feel for your own reflection. It does not diagnose or treat any condition.</p>
    </div>
  );
}
