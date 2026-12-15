"use client";
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { DayPoint } from "@lifeos/database";
import { formatShortWeekday } from "@lifeos/business-logic";
import { Card, CardHeader } from "@/components/ui/card";
import { BarChart3 } from "lucide-react";

export function WeeklyChart({ week }: { week: DayPoint[] }) {
  const data = week.map((d) => ({ ...d, day: formatShortWeekday(d.date) }));
  const hasData = week.some((d) => d.habitRate !== null || d.score !== null);
  return (
    <Card>
      <CardHeader icon={<BarChart3 size={16} />} title="Weekly performance" subtitle="Habit completion and daily score, last 7 days" />
      {hasData ? (
        <>
          <div className="h-56" role="img" aria-label="Chart of habit completion and daily score for the last 7 days">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--color-border)" strokeDasharray="3 3" />
                <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: "var(--color-text-subtle)", fontSize: 12 }} />
                <YAxis domain={[0, 100]} tickLine={false} axisLine={false} tick={{ fill: "var(--color-text-subtle)", fontSize: 12 }} />
                <Tooltip
                  cursor={{ fill: "var(--color-surface-2)" }}
                  contentStyle={{ background: "var(--color-surface)", border: "1px solid var(--color-border)", borderRadius: 12, fontSize: 12 }}
                  labelStyle={{ color: "var(--color-text)" }}
                  formatter={(v, name) => [v === null || v === undefined ? "No data" : `${v}${name === "Habits" ? "%" : ""}`, name]}
                />
                <Bar dataKey="habitRate" name="Habits" fill="var(--color-habits)" fillOpacity={0.85} radius={[6, 6, 2, 2]} maxBarSize={28} isAnimationActive={false} />
                <Line dataKey="score" name="Score" stroke="var(--color-accent-2)" strokeWidth={2.5} dot={{ r: 3 }} connectNulls={false} type="monotone" />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex gap-4 text-caption text-text-muted">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-habits" /> Habit completion %</span>
            <span className="flex items-center gap-1.5"><span className="h-0.5 w-3 rounded bg-accent-2" /> LIFEOS score</span>
          </div>
        </>
      ) : (
        <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-border text-center text-[13px] text-text-subtle">
          Your week will appear here as you log habits and activities.
        </div>
      )}
    </Card>
  );
}
