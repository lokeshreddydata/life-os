"use client";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatDuration } from "@lifeos/business-logic";

export type ValueFormat = "duration" | "decimal1" | "integer" | "rating" | "number";

export interface ChartPoint {
  date: string;
  value: number | null;
  /** Optional second series, drawn as a line (e.g. a moving average). */
  trend?: number | null;
}

function format(v: number, f: ValueFormat, unit?: string): string {
  if (f === "duration") return formatDuration(Math.round(v));
  if (f === "decimal1") return `${v.toFixed(1)}${unit ? ` ${unit}` : ""}`;
  if (f === "rating") return `${v.toFixed(1)}/5`;
  if (f === "number") return `${Number.isInteger(v) ? v : v.toFixed(1)}${unit ? ` ${unit}` : ""}`;
  return `${Math.round(v).toLocaleString()}${unit ? ` ${unit}` : ""}`;
}

function axisTick(v: number, f: ValueFormat): string {
  if (f === "duration") return `${Math.round(v / 60)}h`;
  if (f === "decimal1") return v.toFixed(0);
  if (Math.abs(v) >= 1000) return `${(v / 1000).toFixed(v % 1000 === 0 ? 0 : 1)}k`;
  return String(Math.round(v));
}

function dayLabel(date: string, days: number, bucket: "day" | "week" | "month" = "day"): string {
  const d = new Date(`${date}T12:00:00Z`);
  if (bucket === "month") return d.toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" });
  return days <= 7 && bucket === "day"
    ? d.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" })
    : d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function TrendChart({
  data,
  kind,
  color,
  format: f,
  unit,
  target,
  targetLabel = "Target",
  domain,
  valueName,
  trendName,
  trendColor,
  label,
  height = 240,
  bucket = "day",
}: {
  data: ChartPoint[];
  kind: "bar" | "line";
  color: string;
  format: ValueFormat;
  unit?: string;
  target?: number | null;
  targetLabel?: string;
  domain?: [number | "auto" | "dataMin", number | "auto" | "dataMax"];
  valueName: string;
  trendName?: string;
  /** Draws the second series in its own colour with dots, as a separate measure rather than a trend. */
  trendColor?: string;
  /** Accessible description of the chart. */
  label: string;
  height?: number;
  /** Points are days, or weekly / monthly averages (dated by their first day). */
  bucket?: "day" | "week" | "month";
}) {
  const rows = data.map((p) => ({ ...p, day: dayLabel(p.date, data.length, bucket) }));
  const tick = { fill: "var(--color-text-subtle)", fontSize: 12 };
  const interval = data.length <= 7 ? 0 : bucket === "month" ? (data.length <= 12 ? 0 : 2) : data.length <= 31 ? 4 : bucket === "week" ? 7 : 13;
  // Whole-hour ticks for durations (0h, 2h, 4h…) instead of awkward fractions.
  let ticks: number[] | undefined;
  if (f === "duration") {
    const max = Math.max(target ?? 0, ...data.map((p) => p.value ?? 0));
    const step = max > 12 * 60 ? 240 : 120;
    ticks = [];
    for (let t = 0; t <= Math.ceil(max / step) * step; t += step) ticks.push(t);
  }
  return (
    <div style={{ height }} role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--color-border)" strokeDasharray="3 3" />
          <XAxis dataKey="day" tickLine={false} axisLine={false} tick={tick} interval={interval} minTickGap={8} />
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={tick}
            width={44}
            domain={domain ?? [0, "auto"]}
            ticks={ticks}
            tickFormatter={(v: number) => axisTick(v, f)}
            allowDecimals={f !== "integer"}
          />
          <Tooltip
            cursor={{ fill: "var(--color-surface-2)" }}
            contentStyle={{ background: "var(--color-surface)", border: "1px solid var(--color-border)", borderRadius: 12, fontSize: 12 }}
            labelStyle={{ color: "var(--color-text)" }}
            labelFormatter={(_, payload) => {
              const date = payload?.[0]?.payload?.date as string | undefined;
              if (!date) return "";
              const d = new Date(`${date}T12:00:00Z`);
              if (bucket === "month") return `${d.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })} (daily average)`;
              if (bucket === "week") return `Week of ${d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })} (daily average)`;
              return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
            }}
            formatter={(v, name) => [typeof v === "number" ? format(v, f, unit) : "Not logged", name]}
          />
          {target ? (
            <ReferenceLine
              y={target}
              stroke="var(--color-text-subtle)"
              strokeDasharray="4 4"
              label={{ value: targetLabel, position: "insideTopLeft", fill: "var(--color-text-subtle)", fontSize: 11 }}
            />
          ) : null}
          {kind === "bar" ? (
            <Bar dataKey="value" name={valueName} fill={color} fillOpacity={0.85} radius={[5, 5, 2, 2]} maxBarSize={26} isAnimationActive={false} />
          ) : (
            <Line
              dataKey="value"
              name={valueName}
              stroke={color}
              // With a trend line, measurements are drawn as dots only so the average reads clearly.
              strokeWidth={trendName && !trendColor ? 0 : 2.5}
              dot={{ r: trendName && !trendColor ? 4 : data.length > 31 ? 2 : 3, fill: color, fillOpacity: trendName && !trendColor ? 0.45 : 1 }}
              connectNulls={false}
              type="monotone"
              isAnimationActive={false}
            />
          )}
          {trendName ? (
            <Line
              dataKey="trend"
              name={trendName}
              stroke={trendColor ?? color}
              strokeWidth={2.5}
              dot={trendColor ? { r: data.length > 31 ? 2 : 3, fill: trendColor } : false}
              connectNulls={!trendColor}
              type="monotone"
              isAnimationActive={false}
            />
          ) : null}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
