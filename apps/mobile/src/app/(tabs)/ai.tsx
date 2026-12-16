import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import {
  askAssistant,
  deleteConversation,
  getBriefing,
  getConversation,
  latestInsights,
  listConversations,
  type AiInsight,
  type AiStructured,
} from "@lifeos/database";
import { Banner, Button, Card, H1, H2, Input, Muted, Screen } from "@/components/ui";
import { RemoveButton } from "@/components/screen-header";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { useLoader } from "@/lib/use-loader";

type Msg = { id: string; role: string; content: string; structured: AiStructured | null };

const STARTERS = ["How did I sleep this week?", "How much water did I drink last month?", "Which habits did I keep up in the past 2 weeks?"];

/** One assistant answer: safety notice first, then the answer and what it was based on. */
function AnswerBody({ text, s }: { text: string; s: AiStructured | null }) {
  if (s?.error) return <Text accessibilityRole="alert" className="text-[14px] text-text-muted">{text}</Text>;
  return (
    <View className="gap-2.5">
      {s?.safety_flag === "urgent" ? (
        <View accessibilityRole="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2">
          <Text className="text-[13px] font-semibold text-danger">This may be urgent. Contact your local emergency number now.</Text>
        </View>
      ) : null}
      {s?.safety_flag === "see_professional" ? (
        <Muted className="text-caption">Worth discussing with a doctor or another qualified professional.</Muted>
      ) : null}
      <Text className="text-[15px] leading-6 text-text">{text}</Text>
      {s?.highlights?.length ? (
        <View className="gap-1"><H2>Highlights</H2>{s.highlights.map((h) => <Text key={h} className="text-[14px] text-text">• {h}</Text>)}</View>
      ) : null}
      {s?.suggestions?.length ? (
        <View className="gap-1"><H2>Suggestions</H2>{s.suggestions.map((h) => <Text key={h} className="text-[14px] text-text">• {h}</Text>)}</View>
      ) : null}
      {s?.uncertainty ? <Muted className="text-caption">{s.uncertainty}</Muted> : null}
      {s?.period || s?.data_used?.length ? (
        <Muted className="text-caption">
          {[s.period ? `Period: ${s.period.label}` : null, s.data_used?.length ? `Based on: ${s.data_used.join(", ")}` : null].filter(Boolean).join(". ")}
        </Muted>
      ) : null}
    </View>
  );
}

function Briefing({ kind, insight, enabled, onDone }: { kind: "daily" | "weekly"; insight: AiInsight | null; enabled: boolean; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const c = insight?.content as (AiStructured & { answer?: string }) | null;
  async function make() {
    setBusy(true);
    setError(null);
    try {
      await getBriefing(supabase, kind, !!insight);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create it.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="gap-3">
      <View>
        <H2>{kind === "daily" ? "Daily briefing" : "Weekly summary"}</H2>
        {insight ? <Muted className="text-caption">{kind === "daily" ? `For ${insight.period_start}` : `${insight.period_start} to ${insight.period_end}`}</Muted> : null}
      </View>
      {c?.answer ? <AnswerBody text={c.answer} s={c} /> : <Muted>{kind === "daily" ? "A short look at yesterday, from what you logged." : "Last full week compared with the week before."}</Muted>}
      <Banner message={error} />
      <Button
        title={insight ? "Refresh" : kind === "daily" ? "Create today's briefing" : "Create weekly summary"}
        variant={insight ? "secondary" : "primary"}
        onPress={make}
        loading={busy}
        disabled={!enabled}
      />
    </Card>
  );
}

/**
 * LIFEOS Intelligence. Answers come from the `ai-assistant` Edge Function,
 * which holds the AI key, checks consent, safety and rate limits, and stores
 * the conversation. This screen only reads what is stored.
 */
export default function AI() {
  const { profile } = useAuth();
  const enabled = !!profile?.ai_enabled;
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const { data, reload } = useLoader(
    useCallback(async () => ({ conversations: await listConversations(supabase, 10), insights: await latestInsights(supabase) }), []),
  );

  async function open(id: string | null) {
    setError(null);
    setConversationId(id);
    if (!id) return setMessages([]);
    const c = await getConversation(supabase, id);
    setMessages((c?.messages ?? []).map((m) => ({ id: m.id, role: m.role, content: m.content, structured: m.structured as AiStructured | null })));
  }

  async function ask(text = q) {
    const message = text.trim();
    if (!message || asking) return;
    setAsking(true);
    setError(null);
    setMessages((m) => [...m, { id: `pending-${Date.now()}`, role: "user", content: message, structured: null }]);
    try {
      const r = await askAssistant(supabase, message, conversationId);
      setQ("");
      await open(r.conversationId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "LIFEOS Intelligence is unavailable right now.");
      if (conversationId) await open(conversationId);
    } finally {
      setAsking(false);
      void reload();
    }
  }

  return (
    <Screen>
      <View className="pt-2">
        <H1>LIFEOS Intelligence</H1>
        <Muted>Answers from your own tracked data. Not medical advice.</Muted>
      </View>

      {!enabled ? (
        <Card className="gap-3">
          <H2>LIFEOS Intelligence is off</H2>
          <Muted>When you turn it on, a short summary of your tracked numbers is sent to the AI service to answer your questions. Journal entries stay private unless you allow them separately.</Muted>
          <Button title="Turn on in Profile" variant="secondary" onPress={() => router.push("/(tabs)/profile" as never)} />
        </Card>
      ) : null}

      <Card className="gap-3">
        <View className="flex-row items-center justify-between">
          <H2>{conversationId ? "Conversation" : "New conversation"}</H2>
          {conversationId ? (
            <Pressable accessibilityRole="button" onPress={() => open(null)}>
              <Text className="text-[13px] font-medium text-accent">New conversation</Text>
            </Pressable>
          ) : null}
        </View>
        {messages.length === 0 ? (
          <View className="flex-row flex-wrap gap-2">
            {STARTERS.map((s) => (
              <Pressable key={s} accessibilityRole="button" disabled={!enabled || asking} onPress={() => ask(s)} className="rounded-full border border-border px-3 py-1.5 active:opacity-70">
                <Text className="text-[13px] text-text">{s}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {messages.map((m) =>
          m.role === "user" ? (
            <View key={m.id} className="self-end max-w-[85%] rounded-2xl bg-accent/15 px-3 py-2">
              <Text className="text-[14.5px] text-text">{m.content}</Text>
            </View>
          ) : (
            <View key={m.id} className="rounded-2xl border border-border px-3 py-2.5">
              <AnswerBody text={m.content} s={m.structured} />
            </View>
          ),
        )}
        {asking ? <Muted>Looking at your data…</Muted> : null}
        <Banner message={error} />
        <Input accessibilityLabel="Ask LIFEOS Intelligence" value={q} onChangeText={setQ} placeholder="Ask about your sleep, habits, water…" maxLength={2000} multiline editable={enabled} />
        <Button title="Send" onPress={() => ask()} loading={asking} disabled={!enabled || !q.trim()} />
      </Card>

      <Briefing kind="daily" insight={data?.insights.daily ?? null} enabled={enabled} onDone={reload} />
      <Briefing kind="weekly" insight={data?.insights.weekly ?? null} enabled={enabled} onDone={reload} />

      {data?.conversations.length ? (
        <Card className="gap-1">
          <H2>Recent conversations</H2>
          {data.conversations.map((c) => (
            <View key={c.id} className="flex-row items-center justify-between border-b border-border py-2">
              <Pressable accessibilityRole="link" onPress={() => open(c.id)} className="flex-1 pr-3 active:opacity-70">
                <Text numberOfLines={1} className={c.id === conversationId ? "text-[14px] font-semibold text-accent" : "text-[14px] text-text"}>{c.title ?? "Conversation"}</Text>
              </Pressable>
              <RemoveButton
                label={`Delete conversation ${c.title ?? ""}`}
                onConfirm={async () => {
                  await deleteConversation(supabase, c.id);
                  if (c.id === conversationId) await open(null);
                  void reload();
                }}
              />
            </View>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}
