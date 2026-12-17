import { kgToLb, mlToFlOz, type SeriesPoint } from "@lifeos/business-logic";
import type { ValueFormat } from "@/components/health/trend-chart";

/** How each analytics metric is drawn, and where its data is logged. */
export const METRIC_STYLE: Record<
  string,
  { color: string; kind: "bar" | "line"; format: ValueFormat; unit?: string; domain?: [number, number]; href: string }
> = {
  score: { color: "var(--color-accent)", kind: "line", format: "integer", domain: [0, 100], href: "/dashboard" },
  habits: { color: "var(--color-habits)", kind: "bar", format: "integer", unit: "%", domain: [0, 100], href: "/habits" },
  sleep: { color: "var(--color-sleep)", kind: "bar", format: "duration", href: "/health/sleep" },
  water: { color: "var(--color-water)", kind: "bar", format: "integer", unit: "ml", href: "/health/hydration" },
  steps: { color: "var(--color-activity)", kind: "bar", format: "integer", href: "/health/activity" },
  exercise: { color: "var(--color-activity)", kind: "bar", format: "integer", unit: "min", href: "/health/activity" },
  weight: { color: "var(--color-personal)", kind: "line", format: "decimal1", unit: "kg", href: "/health/weight" },
  mood: { color: "var(--color-mental)", kind: "line", format: "rating", domain: [1, 5], href: "/mind" },
  stress: { color: "var(--color-mental)", kind: "line", format: "rating", domain: [1, 5], href: "/mind" },
  calories: { color: "var(--color-nutrition)", kind: "bar", format: "integer", unit: "kcal", href: "/nutrition" },
};

/** Chart points in the user's units (lb, fl oz for imperial). */
export function chartPoints(key: string, points: SeriesPoint[], units: "metric" | "imperial") {
  const style = METRIC_STYLE[key]!;
  if (units === "imperial" && key === "weight") return { points: points.map((p) => ({ ...p, value: p.value === null ? null : kgToLb(p.value) })), unit: "lb", domain: undefined };
  if (units === "imperial" && key === "water") return { points: points.map((p) => ({ ...p, value: p.value === null ? null : mlToFlOz(p.value) })), unit: "fl oz", domain: undefined };
  return { points, unit: style.unit, domain: key === "weight" ? (["auto", "auto"] as never) : style.domain };
}
