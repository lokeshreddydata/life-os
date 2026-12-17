import { useCallback, useState } from "react";
import { Text, View } from "react-native";
import { addDays, localDate, zonedTimeToUtc } from "@lifeos/business-logic";
import {
  connectHealthConnect,
  deleteHealthConnectData,
  disconnectHealthConnect,
  getHealthConnect,
  importHealthConnect,
  recordHealthConnectError,
} from "@lifeos/database";
import { Banner, Button, Card, H2, Muted, Screen } from "@/components/ui";
import { ScreenHeader } from "@/components/screen-header";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { useLoader } from "@/lib/use-loader";
import { hcAvailability, hcOpenSettings, hcRead, hcRequestPermissions, hcRevoke, type HcRecordType } from "@/lib/health-connect";

const LABELS: Record<string, string> = { Steps: "Steps", SleepSession: "Sleep", Weight: "Weight", RestingHeartRate: "Resting heart rate", ExerciseSession: "Workouts" };
const FIRST_SYNC_DAYS = 30;

export default function HealthConnect() {
  const { profile } = useAuth();
  const tz = profile?.timezone ?? "UTC";
  const { data, msg, setMsg, busy, run } = useLoader(
    useCallback(async () => ({ hc: await getHealthConnect(supabase), availability: await hcAvailability() }), []),
  );
  const [syncing, setSyncing] = useState(false);
  const hc = data?.hc;
  const connected = hc?.status === "connected";

  async function sync(types: string[], lastSynced: string | null) {
    setSyncing(true);
    try {
      // From local midnight, so a day's step total is never cut short. Re-read 2 days to catch late records.
      const startDay = lastSynced ? addDays(localDate(tz, new Date(lastSynced)), -2) : addDays(localDate(tz), -FIRST_SYNC_DAYS);
      const rows = await hcRead(types as HcRecordType[], zonedTimeToUtc(startDay, "00:00", tz), tz);
      const n = await importHealthConnect(supabase, rows);
      const total = n.metrics + n.sleep + n.workouts;
      setMsg({ text: total ? `Imported ${n.metrics} measurements, ${n.sleep} nights of sleep and ${n.workouts} workouts.` : "Up to date. Nothing new to import.", ok: true });
    } catch (e) {
      const text = e instanceof Error ? e.message : "Sync failed.";
      await recordHealthConnectError(supabase, text).catch(() => undefined);
      setMsg({ text: `Sync failed: ${text}`, ok: false });
    } finally {
      setSyncing(false);
    }
  }

  async function connect() {
    const granted = await hcRequestPermissions().catch((e) => {
      setMsg({ text: e instanceof Error ? e.message : "Health Connect could not start.", ok: false });
      return null;
    });
    if (!granted) return;
    if (granted.length === 0) return setMsg({ text: "No data types were allowed, so nothing was connected.", ok: false });
    const ok = await run(() => connectHealthConnect(supabase, granted), "Connected.");
    if (ok) await sync(granted, null);
  }

  const availability = data?.availability;
  return (
    <Screen>
      <ScreenHeader title="Health Connect" subtitle="Import steps, sleep, weight, resting heart rate and workouts from Android." />
      {msg ? <Banner message={msg.text} tone={msg.ok ? "success" : "danger"} /> : null}

      <Card className="gap-2">
        <H2>How it works</H2>
        <Muted>Only the types you allow are read, from this phone, when you open LIFEOS or tap Sync. LIFEOS never writes to Health Connect. Imported entries are marked as from Health Connect and are never merged into what you logged yourself.</Muted>
      </Card>

      {availability === "unsupported" ? (
        <Banner message="Health Connect needs the LIFEOS Android app (not Expo Go or the web version)." />
      ) : availability === "not_installed" ? (
        <Banner message="Health Connect isn't available on this phone. On Android 13 and older, install Health Connect from Google Play." />
      ) : availability === "needs_update" ? (
        <Banner message="Update Health Connect from Google Play, then come back." />
      ) : null}

      <Card className="gap-3">
        <View className="flex-row items-center justify-between">
          <H2>Status</H2>
          <Text className={connected ? "text-[13px] font-medium text-success" : "text-[13px] text-text-muted"}>{connected ? "Connected" : "Not connected"}</Text>
        </View>
        {connected ? (
          <>
            <Muted>Reads: {hc!.scopes.map((s) => LABELS[s] ?? s).join(", ")}</Muted>
            <Muted>{hc!.last_synced_at ? `Last synced ${new Date(hc!.last_synced_at).toLocaleString()}` : "Not synced yet."}</Muted>
            {hc!.last_error ? <Muted className="text-warning">Last problem: {hc!.last_error}</Muted> : null}
            <Button title="Sync now" onPress={() => sync(hc!.scopes, hc!.last_synced_at)} loading={syncing} disabled={availability !== "available"} />
            <Button title="Choose data types" variant="secondary" onPress={hcOpenSettings} disabled={availability !== "available"} />
            <Button
              title="Disconnect"
              variant="secondary"
              loading={busy}
              onPress={() =>
                run(async () => {
                  if (availability === "available") await hcRevoke().catch(() => undefined);
                  await disconnectHealthConnect(supabase);
                }, "Disconnected. Data already imported stays until you delete it.")
              }
            />
          </>
        ) : (
          <Button title="Connect Health Connect" onPress={connect} loading={busy || syncing} disabled={availability !== "available"} />
        )}
      </Card>

      {hc ? (
        <Card className="gap-2 border-danger/30">
          <H2>Imported data</H2>
          <Muted>Deletes every entry that came from Health Connect. What you logged yourself stays.</Muted>
          <Button title="Delete imported data" variant="danger" loading={busy} onPress={() => run(() => deleteHealthConnectData(supabase), "Imported data deleted.")} />
        </Card>
      ) : null}
    </Screen>
  );
}
