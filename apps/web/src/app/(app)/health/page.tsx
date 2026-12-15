import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, Droplets, Moon, Scale, Smile } from "lucide-react";
import { formatDuration, formatVolume, formatWeight, kgToLb, mlToFlOz, moodLabel, parseTrendRange } from "@lifeos/business-logic";
import { getHealthOverview } from "@lifeos/database";
import { requireProfile } from "@/lib/auth";
import { PageHeader, RangeTabs } from "@/components/health/range-tabs";
import { TrendChart, type ChartPoint, type ValueFormat } from "@/components/health/trend-chart";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export const metadata: Metadata = { title: "Health" };

function Panel({
  href,
  title,
  icon,
  color,
  value,
  sub,
  chart,
  empty,
}: {
  href: string;
  title: string;
  icon: ReactNode;
  color: string;
  value: string | null;
  sub: string;
  chart: { data: ChartPoint[]; kind: "bar" | "line"; format: ValueFormat; unit?: string; target?: number | null; domain?: [number, number] } | null;
  empty: string;
}) {
  return (
    <Link href={href} className="lo-card group block p-5 transition-colors hover:border-text-subtle/40">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: `color-mix(in srgb, ${color} 14%, transparent)`, color }}>
            {icon}
          </span>
          <h2 className="text-[15px] font-semibold tracking-tight">{title}</h2>
        </div>
        <ArrowRight size={16} className="text-text-subtle transition-transform group-hover:translate-x-0.5" />
      </div>
      <p className="text-[24px] font-semibold tracking-tight">{value ?? <span className="text-text-subtle">—</span>}</p>
      <p className="mb-3 text-caption text-text-muted">{sub}</p>
      {chart ? (
        <TrendChart {...chart} color={color} valueName={title} label={`${title} over the selected range`} height={130} />
      ) : (
        <div className="flex h-[130px] items-center justify-center rounded-xl border border-dashed border-border px-4 text-center text-[13px] text-text-subtle">{empty}</div>
      )}
    </Link>
  );
}

export default async function HealthPage({ searchParams }: PageProps<"/health">) {
  const { supabase, profile } = await requireProfile();
  const sp = await searchParams;
  const range = sp.range ? parseTrendRange(sp.range) : 7;
  const { sleep, water, weight, mood } = await getHealthOverview(supabase, range);
  const units = profile.unit_system as "metric" | "imperial";
  const imperial = units === "imperial";
  const kg = (v: number) => Math.round((imperial ? kgToLb(v) : v) * 10) / 10;
  const ml = (v: number) => (imperial ? Math.round(mlToFlOz(v)) : v);
  const wLo = weight.stats.min === null ? 0 : Math.floor(kg(weight.stats.min) - 1);
  const wHi = weight.stats.max === null ? 0 : Math.ceil(kg(weight.stats.max) + 1);

  return (
    <div className="space-y-5 lo-fade-in">
      <PageHeader title="Health" subtitle="Sleep, hydration, weight and mood at a glance. Open a card to log and see detail.">
        <RangeTabs basePath="/health" current={range} />
      </PageHeader>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <Panel
          href={`/health/sleep?range=${range}`}
          title="Sleep"
          icon={<Moon size={16} />}
          color="var(--color-sleep)"
          value={sleep.stats.average === null ? null : formatDuration(Math.round(sleep.stats.average))}
          sub={sleep.stats.loggedDays ? `Average over ${plural(sleep.stats.loggedDays, "logged night")}` : "No nights logged in this range"}
          chart={sleep.stats.loggedDays ? { data: sleep.duration, kind: "bar", format: "duration", target: sleep.targetMinutes } : null}
          empty="Log a night of sleep to see your pattern."
        />
        <Panel
          href={`/health/hydration?range=${range}`}
          title="Hydration"
          icon={<Droplets size={16} />}
          color="var(--color-water)"
          value={water.stats.average === null ? null : formatVolume(Math.round(water.stats.average), units)}
          sub={water.stats.loggedDays ? `Daily average over ${plural(water.stats.loggedDays, "logged day")}` : "No water logged in this range"}
          chart={
            water.stats.loggedDays
              ? {
                  data: water.daily.map((p) => ({ date: p.date, value: p.value === null ? null : ml(p.value) })),
                  kind: "bar",
                  format: "integer",
                  unit: imperial ? "fl oz" : "ml",
                  target: water.targetMl ? ml(water.targetMl) : null,
                }
              : null
          }
          empty="Add a glass of water to start."
        />
        <Panel
          href={`/health/weight?range=${range}`}
          title="Weight"
          icon={<Scale size={16} />}
          color="var(--color-activity)"
          value={weight.latest ? formatWeight(weight.latest.kg, units) : null}
          sub={
            weight.change
              ? `${weight.change.changeKg > 0 ? "+" : ""}${kg(weight.change.changeKg).toFixed(1)} ${imperial ? "lb" : "kg"} in this range`
              : weight.latest
                ? "Latest measurement"
                : "No measurements yet"
          }
          chart={
            weight.stats.loggedDays
              ? { data: weight.daily.map((p) => ({ date: p.date, value: p.value === null ? null : kg(p.value) })), kind: "line", format: "decimal1", unit: imperial ? "lb" : "kg", domain: [wLo, wHi] }
              : null
          }
          empty="Add a measurement to start your trend."
        />
        <Panel
          href={`/mind?range=${range}`}
          title="Mood"
          icon={<Smile size={16} />}
          color="var(--color-mental)"
          value={mood.stats.mood.average === null ? null : `${mood.stats.mood.average.toFixed(1)}/5`}
          sub={mood.stats.mood.average === null ? "No check-ins in this range" : `${moodLabel(mood.stats.mood.average)} on average, ${plural(mood.stats.mood.loggedDays, "check-in")}`}
          chart={mood.stats.mood.loggedDays ? { data: mood.mood, kind: "line", format: "rating", domain: [1, 5] } : null}
          empty="A daily check-in takes a few seconds."
        />
      </div>

      <p className="pb-2 text-caption text-text-subtle">All numbers come from your own entries. Days without an entry are shown as gaps, not zeros.</p>
    </div>
  );
}
