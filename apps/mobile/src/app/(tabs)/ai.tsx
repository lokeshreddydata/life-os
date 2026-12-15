import { useState } from "react";
import { Text, View } from "react-native";
import { Banner, Button, Card, H1, H2, Input, Muted, Screen } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

interface Answer {
  answer: string;
  highlights?: string[];
  suggestions?: string[];
  uncertainty?: string;
  conversationId?: string;
}

/**
 * LIFEOS Intelligence. Calls the `ai-assistant` Edge Function, which holds
 * the OpenAI key server-side, checks consent and rate limits. If the server
 * has no key configured, the function says so and this screen shows it.
 */
export default function AI() {
  const { profile } = useAuth();
  const [q, setQ] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function ask() {
    if (!q.trim()) return;
    setLoading(true);
    setError(null);
    const { data, error: e } = await supabase.functions.invoke<Answer>("ai-assistant", { body: { message: q.trim(), conversationId } });
    setLoading(false);
    if (e) {
      let message = "LIFEOS Intelligence is unavailable right now.";
      try {
        const body = await (e as { context?: Response }).context?.json();
        if (body?.message) message = body.message;
      } catch {
        // keep the generic message
      }
      return setError(message);
    }
    setAnswer(data);
    setConversationId(data?.conversationId);
    setQ("");
  }

  return (
    <Screen>
      <View className="pt-2">
        <H1>LIFEOS Intelligence</H1>
        <Muted>Answers from your own tracked data. Not medical advice.</Muted>
      </View>
      {!profile?.ai_enabled ? (
        <Banner message="AI is off. Turn on LIFEOS Intelligence in Profile > Privacy to let it read your daily summaries." />
      ) : null}
      <Banner message={error} />
      <Card className="gap-3">
        <Input value={q} onChangeText={setQ} placeholder="How was my health this week?" maxLength={2000} onSubmitEditing={ask} />
        <Button title="Ask" onPress={ask} loading={loading} disabled={!profile?.ai_enabled || !q.trim()} />
      </Card>
      {answer ? (
        <Card className="gap-3">
          <Text className="text-[15px] leading-6 text-text">{answer.answer}</Text>
          {answer.highlights?.length ? (
            <View className="gap-1"><H2>Highlights</H2>{answer.highlights.map((h) => <Text key={h} className="text-[14px] text-text">• {h}</Text>)}</View>
          ) : null}
          {answer.suggestions?.length ? (
            <View className="gap-1"><H2>Suggestions</H2>{answer.suggestions.map((s) => <Text key={s} className="text-[14px] text-text">• {s}</Text>)}</View>
          ) : null}
          {answer.uncertainty ? <Muted className="text-caption">{answer.uncertainty}</Muted> : null}
        </Card>
      ) : null}
    </Screen>
  );
}
