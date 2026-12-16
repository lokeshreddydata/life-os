import { useState } from "react";
import { Alert, Pressable, Switch, Text, View } from "react-native";
import { router } from "expo-router";
import { formatDuration, formatHeight, formatVolume } from "@lifeos/business-logic";
import { updateProfile } from "@lifeos/database";
import { Banner, Button, Card, H1, H2, Input, Muted, Screen } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row justify-between py-1.5">
      <Text className="text-[14px] text-text-muted">{label}</Text>
      <Text className="text-[14px] text-text">{value}</Text>
    </View>
  );
}

export default function Profile() {
  const { session, profile, refreshProfile } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);
  if (!profile) return null;
  const units = profile.unit_system as "metric" | "imperial";

  async function toggleAi(v: boolean, key: "aiEnabled" | "aiIncludeJournal" = "aiEnabled") {
    try {
      await updateProfile(supabase, { [key]: v });
      await refreshProfile();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    }
  }

  async function deleteAccount() {
    setDeleting(true);
    const { error: e } = await supabase.functions.invoke("delete-account", { body: { confirm: "DELETE" } });
    setDeleting(false);
    if (e) return setError("Account deletion failed. Please try again.");
    await supabase.auth.signOut();
  }

  return (
    <Screen>
      <View className="pt-2">
        <H1>{profile.display_name ?? "Profile"}</H1>
        <Muted>{session?.user.email ?? ""}</Muted>
      </View>
      <Banner message={error} />
      <Card className="gap-1">
        <H2>Insights, records & reminders</H2>
        {[
          { href: "/analytics", label: "Analytics", sub: "Trends from 7 days to a year" },
          { href: "/reports", label: "Reports", sub: "Weekly and monthly, as PDF or CSV" },
          { href: "/records", label: "Health records", sub: "Private lab reports and documents" },
          { href: "/reminders", label: "Reminders", sub: "Water, habits, sleep, with quiet hours" },
          { href: "/health-connect", label: "Connected apps", sub: "Android Health Connect (optional)" },
        ].map((l) => (
          <Pressable key={l.href} accessibilityRole="link" onPress={() => router.push(l.href as never)} className="flex-row items-center justify-between border-b border-border py-2.5 active:opacity-70">
            <View>
              <Text className="text-[15px] font-medium text-text">{l.label}</Text>
              <Text className="text-caption text-text-muted">{l.sub}</Text>
            </View>
            <Text className="text-text-subtle">›</Text>
          </Pressable>
        ))}
      </Card>
      <Card className="gap-1">
        <H2>Lifestyle</H2>
        {[
          { href: "/nutrition", label: "Nutrition", sub: "Meals, calories and protein" },
          { href: "/discipline", label: "Discipline", sub: "Cut down or stop, with streaks" },
          { href: "/goals", label: "Goals", sub: "Goals with linked habits" },
          { href: "/journal", label: "Journal", sub: "Private reflection and gratitude" },
        ].map((l) => (
          <Pressable key={l.href} accessibilityRole="link" onPress={() => router.push(l.href as never)} className="flex-row items-center justify-between border-b border-border py-2.5 active:opacity-70">
            <View>
              <Text className="text-[15px] font-medium text-text">{l.label}</Text>
              <Text className="text-caption text-text-muted">{l.sub}</Text>
            </View>
            <Text className="text-text-subtle">›</Text>
          </Pressable>
        ))}
      </Card>
      <Card>
        <H2>Profile & targets</H2>
        <Row label="Units" value={units === "metric" ? "Metric" : "Imperial"} />
        <Row label="Timezone" value={profile.timezone} />
        <Row label="Height" value={profile.height_cm ? formatHeight(Number(profile.height_cm), units) : "Not set"} />
        <Row label="Water target" value={profile.water_target_ml ? formatVolume(profile.water_target_ml, units) : "Not set"} />
        <Row label="Sleep target" value={profile.sleep_target_minutes ? formatDuration(profile.sleep_target_minutes) : "Not set"} />
        <Row label="Step target" value={profile.step_target?.toLocaleString() ?? "Not set"} />
        <Row label="Exercise target" value={profile.exercise_target_minutes ? `${profile.exercise_target_minutes} min` : "Not set"} />
        <Muted className="mt-2 text-caption">Edit targets, score weights and units in Settings on the web app.</Muted>
      </Card>
      <Card className="gap-2">
        <H2>Privacy</H2>
        <View className="flex-row items-center justify-between gap-3">
          <Text className="flex-1 text-[14px] text-text">Enable LIFEOS Intelligence (sends a short summary of your tracked numbers, habit and goal names when you ask)</Text>
          <Switch accessibilityLabel="Enable LIFEOS Intelligence" value={profile.ai_enabled} onValueChange={(v) => toggleAi(v)} />
        </View>
        <View className="flex-row items-center justify-between gap-3">
          <Text className="flex-1 text-[14px] text-text">Let it read recent journal entries when I ask about my journal</Text>
          <Switch accessibilityLabel="Allow journal access" value={profile.ai_include_journal} disabled={!profile.ai_enabled} onValueChange={(v) => toggleAi(v, "aiIncludeJournal")} />
        </View>
      </Card>
      <Button title="Sign out" variant="secondary" onPress={() => supabase.auth.signOut()} />
      <Card className="gap-3 border-danger/30">
        <H2>Delete account</H2>
        <Muted>Permanently deletes your account and all data. Type DELETE to confirm.</Muted>
        <Input value={confirm} onChangeText={setConfirm} autoCapitalize="characters" />
        <Button
          title="Delete permanently"
          variant="danger"
          loading={deleting}
          disabled={confirm !== "DELETE"}
          onPress={() => Alert.alert("Delete everything?", "This cannot be undone.", [{ text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: deleteAccount }])}
        />
      </Card>
    </Screen>
  );
}
