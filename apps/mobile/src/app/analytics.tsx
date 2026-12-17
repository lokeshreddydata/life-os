import { useCallback, useState } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import {
  ANALYTICS_RANGES,
  RANGE_LABELS,
  changeTone,
  formatMetricChange,
  formatMetricValue,
  kgToLb,
  localDate,
  mlToFlOz,
  resolveAnalyticsRange,
  toCsv,
  type AnalyticsRangeKey,
} from "@lifeos/business-logic";
import { getAnalytics, getExportRows } from "@lifeos/database";
import type { ColorToken } from "@lifeos/shared-ui";
import { Banner, Button, Card, Chip, H2, Input, Muted, Screen } from "@/components/ui";
import { TrendChart } from "@/components/trend-chart";
import { ScreenHeader } from "@/components/screen-header";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { useLoader } from "@/lib/use-loader";
import { shareTextFile } from "@/lib/share";

const COLORS: Record<string, { color: ColorToken; kind: "bar" | "line"; domain?: [number, number] }> = {
  score: { color: "accent", kind: "line", domain: [0, 100] },
  habits: { color: "habits", kind: "bar", domain: [0, 100] },
  sleep: { color: "sleep", kind: "bar" },
  water: { color: "water", kind: "bar" },
  steps: { color: "activity", kind: "bar" },
  exercise: { color: "activity", kind: "bar" },
  weight: { color: "personal", kind: "line" },
  mood: { color: "mental", kind: "line", domain: [1, 5] },
  stress: { color: "mental", kind: "line", domain: [1, 5] },
  calories: { color: "nutrition", kind: "bar" },
};

export default function Analytics() {
  const { profile } = useAuth();
  const today = localDate(profile?.timezone ?? "UTC");
  const units = profile?.unit_system === "imperial" ? "imperial" : "metric";
  const [params, setParams] = useState<{ range: AnalyticsRangeKey; from?: string; to?: string }>({ range: "30d" });
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const { range, error } = resolveAnalyticsRange(params, today);
  const { data, msg, setMsg, busy, run } = useLoader(useCallback(() => getAnalytics(supabase, range), [range.from, range.to, range.key])); // eslint-disable-line react-hooks/exhaustive-deps
  const withData = data?.metrics.filter((m) => m.stats.loggedDays > 0) ?? [];

  return (
    <Screen>
      <ScreenHeader title="Analytics" subtitle="Averages use logged days only, compared with the period before." />
      {msg ? <Banner message={msg.text} tone={msg.ok ? "success" : "danger"} /> : null}
      {error ? <Banner message={`${error} Showing the last 30 days.`} /> : null}
      <View className="flex-row flex-wrap gap-2">
        {ANALYTICS_RANGES.map((r) => (
          <Chip key={r} label={RANGE_LABELS[r]} selected={range.key === r} onPress={() => setParams({ range: r })} />
        ))}
      </View>
      <View className="flex-row items-center gap-2">
        <View className="flex-1"><Input value={from} onChangeText={setFrom} placeholder="From" accessibilityLabel="From date" /></View>
        <View className="flex-1"><Input value={to} onChangeText={setTo} placeholder="To" accessibilityLabel="To date" /></View>
        <Button variant="secondary" title="Apply" onPress={() => setParams({ range: "custom", from: from.trim(), to: to.trim() })} />
      </View>
      <Muted className="-mt-2 text-caption">Custom range: dates as YYYY-MM-DD, up to two years.</Muted>
      <View className="flex-row gap-2">
        <View className="flex-1"><Button variant="secondary" title="Reports" onPress={() => router.push("/reports")} /></View>
        <View className="flex-1">
          <Button
            variant="secondary"
            title="Share CSV"
            loading={busy}
            onPress={() =>
              void run(async () => {
                const { header, rows } = await getExportRows(supabase, range.from, range.to);
                await shareTextFile(`lifeos-${range.from}-to-${range.to}.csv`, toCsv(header, rows), "text/csv");
              }, "CSV ready.")
            }
          />
        </View>
      </View>
      {!data ? <Muted>Loading…</Muted> : null}
      {data && !withData.length ? (
        <Card><Muted>Nothing logged in this range yet. Missing days are never counted as zero.</Muted></Card>
      ) : null}
      {withData.map((m) => {
        const c = COLORS[m.key]!;
        const change = formatMetricChange(m.unit, m.comparison.change, units);
        const tone = changeTone(m.comparison, m.direction);
        const convert = (v: number | null) =>
          v === null ? null : units === "imperial" && m.key === "weight" ? kgToLb(v) : units === "imperial" && m.key === "water" ? mlToFlOz(v) : v;
        return (
          <Card key={m.key} className="gap-2">
            <View className="flex-row items-start justify-between">
              <View>
                <H2>{m.label}</H2>
                <Text className="text-caption text-text-muted">{m.stats.loggedDays} of {m.stats.totalDays} days logged</Text>
              </View>
              <View className="items-end">
                <Text className="text-[18px] font-semibold text-text">{formatMetricValue(m.unit, m.stats.average!, units)}</Text>
                <Text className={`text-caption ${tone === "better" ? "text-success" : tone === "worse" ? "text-warning" : "text-text-subtle"}`}>
                  {change ? `${change} vs before` : "No earlier data"}
                </Text>
              </View>
            </View>
            <TrendChart
              data={m.chart.map((p) => ({ ...p, value: convert(p.value) }))}
              kind={c.kind}
              colorToken={c.color}
              domain={c.domain}
              height={100}
              label={`${m.label}${range.bucket !== "day" ? `, ${range.bucket}ly averages` : ""}`}
            />
          </Card>
        );
      })}
      {data && withData.length && withData.length < data.metrics.length ? (
        <Muted className="text-caption">No data in this range: {data.metrics.filter((m) => !m.stats.loggedDays).map((m) => m.label).join(", ")}.</Muted>
      ) : null}
    </Screen>
  );
}
