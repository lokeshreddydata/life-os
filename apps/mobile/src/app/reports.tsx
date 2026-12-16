import { useCallback, useState } from "react";
import { Text, View } from "react-native";
import { addDays, changeTone, formatMetricChange, formatMetricValue, localDate, toCsv } from "@lifeos/business-logic";
import { getExportRows, getPeriodReport } from "@lifeos/database";
import { Banner, Button, Card, Chip, H2, Muted, Screen } from "@/components/ui";
import { ScreenHeader } from "@/components/screen-header";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { useLoader } from "@/lib/use-loader";
import { reportHtml, sharePdf, shareTextFile } from "@/lib/share";

const fmtDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export default function Reports() {
  const { profile } = useAuth();
  const today = localDate(profile?.timezone ?? "UTC");
  const units = profile?.unit_system === "imperial" ? "imperial" : "metric";
  const [period, setPeriod] = useState<"week" | "month">("week");
  const [date, setDate] = useState<string | undefined>(undefined);
  const { data: r, msg, busy, run } = useLoader(useCallback(() => getPeriodReport(supabase, period, date), [period, date]));
  const next = r && !r.inProgress && addDays(r.to, 1) <= today ? addDays(r.to, 1) : null;

  return (
    <Screen>
      <ScreenHeader title="Reports" subtitle="Your week or month, compared with the one before." />
      {msg ? <Banner message={msg.text} tone={msg.ok ? "success" : "danger"} /> : null}
      <View className="flex-row gap-2">
        <Chip label="Weekly" selected={period === "week"} onPress={() => { setPeriod("week"); setDate(undefined); }} />
        <Chip label="Monthly" selected={period === "month"} onPress={() => { setPeriod("month"); setDate(undefined); }} />
      </View>
      {!r ? <Muted>Loading…</Muted> : (
        <>
          <View className="flex-row items-center justify-between">
            <Button small variant="secondary" title="‹ Previous" onPress={() => setDate(addDays(r.from, -1))} />
            <View className="items-center">
              <Text className="text-[15px] font-semibold text-text">{fmtDate(r.from)} – {fmtDate(r.to)}</Text>
              {r.inProgress ? <Text className="text-caption text-text-muted">in progress</Text> : null}
            </View>
            {next ? <Button small variant="secondary" title="Next ›" onPress={() => setDate(next)} /> : <View className="w-[72px]" />}
          </View>
          <View className="flex-row gap-2">
            <View className="flex-1"><Button title="Share PDF" loading={busy} onPress={() => void run(() => sharePdf(reportHtml(r), `lifeos-${period}ly-report-${r.from}.pdf`), "Report ready.")} /></View>
            <View className="flex-1">
              <Button variant="secondary" title="Share CSV" onPress={() => void run(async () => {
                const { header, rows } = await getExportRows(supabase, r.from, r.to);
                await shareTextFile(`lifeos-${r.from}-to-${r.to}.csv`, toCsv(header, rows), "text/csv");
              }, "CSV ready.")} />
            </View>
          </View>
          <Card className="gap-1.5">
            <H2>Highlights</H2>
            {r.highlights.map((h) => <Text key={h} className="text-[14px] text-text">• {h}</Text>)}
          </Card>
          <Card>
            <H2>Your numbers</H2>
            {r.metrics.map((m) => {
              const ch = formatMetricChange(m.unit, m.comparison.change, units);
              const tone = changeTone(m.comparison, m.direction);
              return (
                <View key={m.key} className="flex-row items-center border-b border-border py-2">
                  <Text className="flex-1 text-[14px] font-medium text-text">{m.label}</Text>
                  <View className="items-end">
                    <Text className={`text-[14px] ${m.stats.average === null ? "text-text-subtle" : "text-text"}`}>
                      {m.stats.average === null ? "Not logged" : formatMetricValue(m.unit, m.stats.average, units)}
                    </Text>
                    <Text className={`text-[11px] ${tone === "better" ? "text-success" : tone === "worse" ? "text-warning" : "text-text-subtle"}`}>
                      {ch ? `${ch} vs before · ` : ""}{m.stats.loggedDays}/{m.stats.totalDays} days
                    </Text>
                  </View>
                </View>
              );
            })}
          </Card>
          <Card className="gap-1">
            <H2>Habits</H2>
            {r.habits.length ? r.habits.map((h) => (
              <Text key={h.name} className="text-[14px] text-text">{h.name}: <Text className="text-text-muted">{h.rate === null ? "no check-ins" : `${h.rate}% · ${h.done} done`}</Text></Text>
            )) : <Muted>No habits yet.</Muted>}
          </Card>
          <Card className="gap-1">
            <H2>Also this {period}</H2>
            <Text className="text-[14px] text-text">Workouts: {r.workouts.count ? `${r.workouts.count} (${r.workouts.minutes} min)` : "none logged"}</Text>
            <Text className="text-[14px] text-text">Journal entries: {r.journalEntries}</Text>
            <Text className="text-[14px] text-text">Goals completed: {r.goalsCompleted.length ? r.goalsCompleted.join(", ") : "none"}</Text>
          </Card>
          <Muted className="text-caption">For personal tracking only, not medical advice.</Muted>
        </>
      )}
    </Screen>
  );
}
