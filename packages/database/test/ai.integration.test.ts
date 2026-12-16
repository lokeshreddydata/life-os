/**
 * Phase 5 (LIFEOS Intelligence) against a running Supabase with the Edge
 * Functions served and pointed at the local OpenAI stand-in:
 *   node scripts/openai-stub.mjs &
 *   supabase functions serve --env-file <file with OPENAI_API_KEY=stub, OPENAI_BASE_URL=http://<docker host>:8787/v1>
 *   AI_STUB_LOG=/tmp/openai-stub.jsonl pnpm test:integration
 * No real AI service is called.
 */
import { existsSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@lifeos/types";
import { addDays } from "@lifeos/business-logic";
import { describe, expect, it } from "vitest";
import {
  addMeal,
  addWater,
  askAssistant,
  completeOnboarding,
  createJournalEntry,
  deleteConversation,
  getBriefing,
  getConversation,
  latestInsights,
  listConversations,
} from "../src";

const url = process.env.SUPABASE_URL;
const anon = process.env.SUPABASE_ANON_KEY;
const stubLog = process.env.AI_STUB_LOG;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
const TZ = "Asia/Kolkata";

async function user(name: string, aiEnabled = true) {
  const client = createClient<Database>(url!, anon!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.signUp({ email: `${name}-${crypto.randomUUID().slice(0, 8)}@example.com`, password: "correct-horse-battery" });
  if (error) throw error;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
  await completeOnboarding(
    client,
    { displayName: name, unitSystem: "metric", timezone: TZ, heightCm: null, weightKg: null, sleepTargetMinutes: 480, waterTargetMl: 2000, stepTarget: null, exerciseTargetMinutes: null, fitnessGoals: [], starterHabits: [] },
    today,
  );
  if (aiEnabled) await client.from("profiles").update({ ai_enabled: true }).eq("id", data.user!.id);
  return { client, today, userId: data.user!.id };
}

const stubRequests = () =>
  (existsSync(stubLog!) ? readFileSync(stubLog!, "utf8") : "")
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l) as { model: string; messages: { role: string; content: string }[]; response_format: { type: string } });

describe.skipIf(!url || !anon || !stubLog)("LIFEOS Intelligence (live Supabase + OpenAI stub)", () => {
  it("needs consent first", async () => {
    const { client } = await user("ai-off", false);
    await expect(askAssistant(client, "How am I doing?")).rejects.toMatchObject({ code: "ai_not_enabled" });
  });

  it("answers from minimised data for the period asked about, with conversation memory", async () => {
    const { client, today } = await user("ai-chat");
    const lastMonday = addDays(today, -(((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7) + 7));
    await addWater(client, 1500, lastMonday);
    await addWater(client, 500, addDays(lastMonday, 1));
    await createJournalEntry(client, { kind: "journal", entryDate: today, body: "PRIVATE-JOURNAL-7731 feeling stressed" });
    await addMeal(client, { mealType: "lunch", description: "SECRET-MEAL-4410", calories: 600, logDate: today });
    const before = stubRequests().length;

    const a = await askAssistant(client, "How much water did I drink last week?");
    expect(a.period).toMatchObject({ label: "last week", from: lastMonday, to: addDays(lastMonday, 6) });
    expect(a.answer).toBe("You logged water on 2 days (last week), averaging 1000 ml on those days.");
    expect(a.safety_flag).toBe("none");

    const reqs = stubRequests().slice(before);
    expect(reqs).toHaveLength(1);
    const sent = JSON.stringify(reqs[0]);
    expect(reqs[0]!.response_format.type).toBe("json_schema");
    expect(reqs[0]!.messages[0]!.role).toBe("system");
    expect(sent).not.toContain("PRIVATE-JOURNAL-7731");
    expect(sent).not.toContain("SECRET-MEAL-4410");
    expect(sent).not.toMatch(/@example\.com/);

    // Follow-up in the same conversation carries the earlier turns.
    const b = await askAssistant(client, "And this month?", a.conversationId);
    expect(b.conversationId).toBe(a.conversationId);
    const follow = stubRequests().at(-1)!;
    expect(follow.messages.map((m) => m.role)).toEqual(["system", "user", "assistant", "user"]);
    expect(follow.messages[1]!.content).toBe("How much water did I drink last week?");

    const conv = await getConversation(client, a.conversationId);
    expect(conv!.messages.map((m) => m.role)).toEqual(["user", "assistant", "user", "assistant"]);
    expect((conv!.messages[1]!.structured as { period: { label: string } }).period.label).toBe("last week");
    expect((await listConversations(client))[0]!.id).toBe(a.conversationId);

    // Another user can't read or continue it.
    const other = await user("ai-other");
    expect(await getConversation(other.client, a.conversationId)).toBeNull();
    await expect(askAssistant(other.client, "hi", a.conversationId)).rejects.toMatchObject({ code: "conversation_not_found" });
    // Clients can't forge assistant messages.
    expect((await client.from("ai_messages").insert({ user_id: (await client.auth.getUser()).data.user!.id, conversation_id: a.conversationId, role: "assistant", content: "forged" })).error).not.toBeNull();

    await deleteConversation(client, a.conversationId);
    expect(await getConversation(client, a.conversationId)).toBeNull();
    expect((await client.from("ai_messages").select("id").eq("conversation_id", a.conversationId)).data).toEqual([]);
  });

  it("journal text is sent only with the journal permission and a question about it", async () => {
    const { client, today, userId } = await user("ai-journal");
    await createJournalEntry(client, { kind: "journal", entryDate: today, body: "JOURNAL-OK-5521 a calm day" });
    await askAssistant(client, "How did I feel this week?");
    expect(JSON.stringify(stubRequests().at(-1))).not.toContain("JOURNAL-OK-5521");
    await client.from("profiles").update({ ai_include_journal: true }).eq("id", userId);
    await askAssistant(client, "How much water this week?");
    expect(JSON.stringify(stubRequests().at(-1))).not.toContain("JOURNAL-OK-5521");
    await askAssistant(client, "How did I feel this week, from my journal?");
    expect(JSON.stringify(stubRequests().at(-1))).toContain("JOURNAL-OK-5521");
  });

  it("urgent messages get an escalation without calling the model", async () => {
    const { client } = await user("ai-urgent");
    const before = stubRequests().length;
    const a = await askAssistant(client, "I have chest pain and my arm feels numb");
    expect(a.safety_flag).toBe("urgent");
    expect(a.answer).toMatch(/emergency/);
    expect(stubRequests().length).toBe(before);
  });

  it("upstream failures and replies that aren't the schema are not shown as answers", async () => {
    const { client } = await user("ai-fail");
    await expect(askAssistant(client, "STUB_FAIL please")).rejects.toMatchObject({ code: "ai_upstream_error" });
    await expect(askAssistant(client, "STUB_JUNK please")).rejects.toMatchObject({ code: "ai_invalid_response" });
  });

  it("briefings are stored once per period and reused", async () => {
    const { client, today } = await user("ai-brief");
    await addWater(client, 2000, addDays(today, -1));
    const before = stubRequests().length;
    const first = await getBriefing(client, "daily");
    expect(first.cached).toBe(false);
    expect(first.insight.insight_type).toBe("daily_briefing");
    expect(first.insight.period_start).toBe(addDays(today, -1));
    expect((first.insight.content as { answer: string }).answer).toMatch(/2000 ml/);
    const again = await getBriefing(client, "daily");
    expect(again.cached).toBe(true);
    expect(again.insight.id).toBe(first.insight.id);
    expect(stubRequests().length).toBe(before + 1);
    const weekly = await getBriefing(client, "weekly");
    expect(weekly.insight.insight_type).toBe("weekly_summary");
    const latest = await latestInsights(client);
    expect(latest.daily!.id).toBe(first.insight.id);
    expect(latest.weekly!.id).toBe(weekly.insight.id);
    // Clients can't write insights themselves.
    expect((await client.from("ai_insights").insert({ user_id: (await client.auth.getUser()).data.user!.id, insight_type: "daily_briefing", content: {} })).error).not.toBeNull();
  });

  it.skipIf(!service)("rate limits per user", async () => {
    const { client, userId } = await user("ai-limit");
    const svc = createClient<Database>(url!, service!, { auth: { persistSession: false } });
    const { data: conv } = await svc.from("ai_conversations").insert({ user_id: userId, title: "x" }).select().single();
    await svc.from("ai_messages").insert(Array.from({ length: 20 }, () => ({ user_id: userId, conversation_id: conv!.id, role: "user", content: "q" })));
    await expect(askAssistant(client, "How am I doing?")).rejects.toMatchObject({ code: "rate_limited" });
  });
});
