import type { Database } from "@lifeos/types";
import { check, checkMaybe, DataError, type LifeosClient } from "./client";

/**
 * LIFEOS Intelligence from the app's side. Answers and briefings are made by
 * the `ai-assistant` and `ai-briefing` Edge Functions (which hold the AI key);
 * the app only reads stored conversations and insights and can delete them.
 */

export type AiConversation = Database["public"]["Tables"]["ai_conversations"]["Row"];
export type AiMessage = Database["public"]["Tables"]["ai_messages"]["Row"];
export type AiInsight = Database["public"]["Tables"]["ai_insights"]["Row"];

export interface AiAnswer {
  conversationId: string;
  answer: string;
  highlights: string[];
  suggestions: string[];
  data_used: string[];
  uncertainty: string;
  safety_flag: "none" | "see_professional" | "urgent";
  period: { from: string; to: string; label: string } | null;
}

export interface AiStructured {
  highlights?: string[];
  suggestions?: string[];
  data_used?: string[];
  uncertainty?: string;
  safety_flag?: string;
  period?: { from: string; to: string; label: string } | null;
  error?: string;
}

/** The function's JSON error body, when a call failed. */
async function functionError(error: unknown): Promise<DataError> {
  const ctx = (error as { context?: Response }).context;
  let body: { error?: string; message?: string } = {};
  try {
    body = ctx ? await ctx.json() : {};
  } catch {
    // not JSON
  }
  return new DataError(body.message ?? "LIFEOS Intelligence is unavailable right now. Please try again later.", body.error ?? String(ctx?.status ?? ""));
}

export async function askAssistant(client: LifeosClient, message: string, conversationId?: string | null): Promise<AiAnswer> {
  const { data, error } = await client.functions.invoke<AiAnswer>("ai-assistant", { body: { message, conversationId: conversationId ?? undefined } });
  if (error) throw await functionError(error);
  return data!;
}

export async function getBriefing(client: LifeosClient, kind: "daily" | "weekly", refresh = false): Promise<{ insight: AiInsight; cached: boolean }> {
  const { data, error } = await client.functions.invoke<{ insight: AiInsight; cached: boolean }>("ai-briefing", { body: { kind, refresh } });
  if (error) throw await functionError(error);
  return data!;
}

export async function listConversations(client: LifeosClient, limit = 30): Promise<AiConversation[]> {
  return check(await client.from("ai_conversations").select("*").order("updated_at", { ascending: false }).limit(limit));
}

export async function getConversation(client: LifeosClient, id: string): Promise<{ conversation: AiConversation; messages: AiMessage[] } | null> {
  const conversation = checkMaybe(await client.from("ai_conversations").select("*").eq("id", id).maybeSingle());
  if (!conversation) return null;
  const messages = check(await client.from("ai_messages").select("*").eq("conversation_id", id).order("created_at").limit(200));
  return { conversation, messages };
}

export async function deleteConversation(client: LifeosClient, id: string): Promise<void> {
  check(await client.from("ai_conversations").delete().eq("id", id));
}

/** The latest stored daily briefing and weekly summary, if any. */
export async function latestInsights(client: LifeosClient): Promise<{ daily: AiInsight | null; weekly: AiInsight | null }> {
  const rows = check(
    await client.from("ai_insights").select("*").in("insight_type", ["daily_briefing", "weekly_summary"]).order("period_start", { ascending: false }).limit(10),
  );
  return { daily: rows.find((r) => r.insight_type === "daily_briefing") ?? null, weekly: rows.find((r) => r.insight_type === "weekly_summary") ?? null };
}

export async function deleteInsight(client: LifeosClient, id: string): Promise<void> {
  check(await client.from("ai_insights").delete().eq("id", id));
}
