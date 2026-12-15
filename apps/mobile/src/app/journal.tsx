import { useCallback, useState } from "react";
import { Text, View } from "react-native";
import { localDate } from "@lifeos/business-logic";
import { createJournalEntry, deleteJournalEntry, listJournal } from "@lifeos/database";
import { journalSchema } from "@lifeos/validation";
import { Banner, Button, Card, Chip, Field, H2, Input, Muted, Screen } from "@/components/ui";
import { RemoveButton, ScreenHeader } from "@/components/screen-header";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { useLoader } from "@/lib/use-loader";

export default function Journal() {
  const { profile } = useAuth();
  const today = localDate(profile?.timezone ?? "UTC");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const { data, msg, setMsg, busy, run } = useLoader(useCallback(() => listJournal(supabase, { search: query, limit: 30 }), [query]));
  const [kind, setKind] = useState<"journal" | "gratitude">("journal");
  const [body, setBody] = useState("");
  const [g, setG] = useState(["", "", ""]);

  return (
    <Screen>
      <ScreenHeader title="Journal" subtitle="Private to you. Never sent to AI unless you allow it." />
      {msg ? <Banner message={msg.text} tone={msg.ok ? "success" : "danger"} /> : null}
      <Card className="gap-3">
        <View className="flex-row gap-2">
          <Chip label="Journal" selected={kind === "journal"} onPress={() => setKind("journal")} />
          <Chip label="Gratitude" selected={kind === "gratitude"} onPress={() => setKind("gratitude")} />
        </View>
        {kind === "journal" ? (
          <Field label="Entry"><Input value={body} onChangeText={setBody} multiline className="h-32 py-3" textAlignVertical="top" placeholder="How was today?" /></Field>
        ) : (
          <>
            <Muted>Three things you're grateful for</Muted>
            {g.map((v, i) => (
              <Input key={i} value={v} onChangeText={(t) => setG(g.map((x, j) => (j === i ? t : x)))} placeholder={`${i + 1}.`} />
            ))}
          </>
        )}
        <Button title="Save entry" loading={busy} onPress={async () => {
          const text = kind === "journal" ? body : g.map((x) => x.trim()).filter(Boolean).join("\n");
          const p = journalSchema.safeParse({ kind, entryDate: today, body: text });
          if (!p.success) return setMsg({ text: p.error.issues[0]?.message ?? "Write something first.", ok: false });
          if (await run(() => createJournalEntry(supabase, p.data), "Entry saved.")) {
            setBody("");
            setG(["", "", ""]);
          }
        }} />
      </Card>
      <Card className="gap-3">
        <View className="flex-row items-center justify-between">
          <H2>Entries</H2>
          {data ? <Muted>{data.streak} day streak</Muted> : null}
        </View>
        <View className="flex-row gap-2">
          <View className="flex-1"><Input value={search} onChangeText={setSearch} placeholder="Search" onSubmitEditing={() => setQuery(search)} returnKeyType="search" /></View>
          <Button variant="secondary" title="Search" onPress={() => setQuery(search)} />
        </View>
        {data?.entries.map((e) => (
          <View key={e.id} className="gap-1 rounded-xl border border-border p-3">
            <View className="flex-row items-center">
              <Text className="flex-1 text-caption text-text-muted">{e.entry_date}{e.kind === "gratitude" ? " · Gratitude" : ""}</Text>
              <RemoveButton label={`entry from ${e.entry_date}`} onConfirm={() => void run(() => deleteJournalEntry(supabase, e.id), "Entry deleted.")} />
            </View>
            {e.title ? <Text className="text-[14px] font-semibold text-text">{e.title}</Text> : null}
            <Text className="text-[14px] text-text" numberOfLines={6}>{e.kind === "gratitude" ? e.body.split("\n").map((l) => `• ${l}`).join("\n") : e.body}</Text>
          </View>
        ))}
        {data && !data.entries.length ? <Muted>{query ? "No entries match your search." : "No entries yet. A single sentence is a great start."}</Muted> : null}
      </Card>
    </Screen>
  );
}
