import { useCallback, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { File as FsFile } from "expo-file-system";
import { localDate } from "@lifeos/business-logic";
import { deleteRecord, listRecords, recordSignedUrl, uploadRecord } from "@lifeos/database";
import { MAX_RECORD_BYTES, RECORD_CATEGORIES, RECORD_CATEGORY_LABELS, parseTags, recordSchema } from "@lifeos/validation";
import { Banner, Button, Card, Chip, Field, H2, Input, Muted, Screen } from "@/components/ui";
import { RemoveButton, ScreenHeader } from "@/components/screen-header";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { useLoader } from "@/lib/use-loader";
import { openPrivateFile } from "@/lib/share";

type Category = (typeof RECORD_CATEGORIES)[number];
const fmtBytes = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export default function Records() {
  const { profile } = useAuth();
  const today = localDate(profile?.timezone ?? "UTC");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Category | undefined>(undefined);
  const { data, msg, setMsg, busy, run } = useLoader(useCallback(() => listRecords(supabase, { search: query, category: filter }), [query, filter]));
  const [picked, setPicked] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<Category>("blood_test");
  const [tags, setTags] = useState("");

  async function pick() {
    const res = await DocumentPicker.getDocumentAsync({
      type: ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/heic", "text/plain"],
      copyToCacheDirectory: true,
    });
    if (res.canceled || !res.assets[0]) return;
    const a = res.assets[0];
    if ((a.size ?? 0) > MAX_RECORD_BYTES) return setMsg({ text: "Files can be up to 25 MB.", ok: false });
    setPicked(a);
    if (!title) setTitle(a.name.replace(/\.[^.]+$/, ""));
  }

  async function upload() {
    if (!picked) return setMsg({ text: "Choose a file first.", ok: false });
    const meta = recordSchema.safeParse({ title, category, recordDate: today, tags: parseTags(tags) });
    if (!meta.success) return setMsg({ text: meta.error.issues[0]?.message ?? "Check the details.", ok: false });
    const ok = await run(async () => {
      const bytes = Platform.OS === "web" && picked.file ? new Uint8Array(await picked.file.arrayBuffer()) : await new FsFile(picked.uri).bytes();
      await uploadRecord(supabase, { bytes, name: picked.name }, meta.data);
    }, "Uploaded. Only you can see it.");
    if (ok) {
      setPicked(null);
      setTitle("");
      setTags("");
    }
  }

  return (
    <Screen>
      <ScreenHeader title="Health records" subtitle="Stored privately. Never public, never sent to the AI." />
      {msg ? <Banner message={msg.text} tone={msg.ok ? "success" : "danger"} /> : null}
      <Card className="gap-3">
        <H2>Upload a record</H2>
        <Button variant="secondary" title={picked ? `${picked.name} · ${fmtBytes(picked.size ?? 0)}` : "Choose file"} onPress={() => void pick()} />
        <Field label="Title"><Input value={title} onChangeText={setTitle} placeholder="Blood test, December" /></Field>
        <View className="flex-row flex-wrap gap-2">
          {RECORD_CATEGORIES.map((c) => <Chip key={c} label={RECORD_CATEGORY_LABELS[c]} selected={category === c} onPress={() => setCategory(c)} />)}
        </View>
        <Field label="Tags (comma separated)"><Input value={tags} onChangeText={setTags} placeholder="thyroid, annual" /></Field>
        <Button title="Upload" loading={busy} onPress={() => void upload()} />
        <Muted className="text-caption">PDF, JPEG, PNG, WebP, HEIC or plain text, up to 25 MB. The file type is checked from its contents.</Muted>
      </Card>
      <Card className="gap-3">
        <H2>Your records</H2>
        <View className="flex-row gap-2">
          <View className="flex-1"><Input value={search} onChangeText={setSearch} placeholder="Search records" onSubmitEditing={() => setQuery(search)} returnKeyType="search" /></View>
          <Button variant="secondary" title="Search" onPress={() => setQuery(search)} />
        </View>
        <View className="flex-row flex-wrap gap-2">
          <Chip label="All" selected={!filter} onPress={() => setFilter(undefined)} />
          {RECORD_CATEGORIES.map((c) => <Chip key={c} label={RECORD_CATEGORY_LABELS[c]} selected={filter === c} onPress={() => setFilter(c)} />)}
        </View>
        {data?.records.map((r) => (
          <View key={r.id} className="flex-row items-center border-b border-border py-2.5">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Open ${r.title}`}
              className="flex-1 pr-2 active:opacity-70"
              onPress={() => void run(async () => openPrivateFile(await recordSignedUrl(supabase, r), r.file_name), "Opened.")}
            >
              <Text className="text-[14px] font-medium text-text">{r.title}</Text>
              <Text className="text-caption text-text-muted">
                {RECORD_CATEGORY_LABELS[r.category as Category] ?? r.category}{r.record_date ? ` · ${r.record_date}` : ""} · {fmtBytes(Number(r.size_bytes))}
                {r.tags.length ? ` · ${r.tags.map((t) => `#${t}`).join(" ")}` : ""}
              </Text>
            </Pressable>
            <RemoveButton label={r.title} onConfirm={() => void run(() => deleteRecord(supabase, r.id), "Record deleted.")} />
          </View>
        ))}
        {data && !data.records.length ? <Muted>{query || filter ? "No records match." : "No records yet."}</Muted> : null}
      </Card>
    </Screen>
  );
}
