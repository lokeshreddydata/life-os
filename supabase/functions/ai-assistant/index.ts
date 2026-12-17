// LIFEOS Intelligence: chat over the user's own data.
//
// Security and privacy rules enforced here:
// - The OpenAI key lives only in Edge Function secrets (OPENAI_API_KEY).
// - The user must have opted in (profiles.ai_enabled).
// - Rate limited per user (hourly + daily).
// - Only minimised aggregates for the period the question is about are sent
//   (see buildContext). Notes, meal descriptions and health record files never
//   are; journal text only with the separate journal permission.
// - Urgent symptoms get an escalation message without a model call.
// - The model must answer in structured JSON, which is validated before it is
//   stored, and is instructed never to diagnose, prescribe or change treatment.
import { admin, authenticate, corsHeaders, json } from "../_shared/http.ts";
import { buildContext, callModel, loadProfile, MODEL, SYSTEM_PROMPT } from "../_shared/ai.ts";
import { localDate, parseQueryRange, URGENT } from "../_shared/ai-logic.ts";

const HOURLY_LIMIT = Number(Deno.env.get("LIFEOS_AI_HOURLY_LIMIT") ?? 20);
const DAILY_LIMIT = Number(Deno.env.get("LIFEOS_AI_DAILY_LIMIT") ?? 100);
const MAX_MESSAGE = 2000;
const HISTORY_MESSAGES = 8;

const ESCALATION = {
  answer:
    "This sounds like it could be urgent. Please contact your local emergency number or go to the nearest emergency department now. If you are thinking about harming yourself, please reach out to a crisis line or someone you trust right away. LIFEOS can't assess emergencies, but you deserve immediate support from a person who can help.",
  highlights: [],
  suggestions: ["Contact emergency services or a crisis line now."],
  data_used: [],
  uncertainty: "LIFEOS does not assess medical emergencies.",
  safety_flag: "urgent",
};

const MESSAGES: Record<string, string> = {
  ai_not_configured: "LIFEOS Intelligence is not set up on this server yet (no AI key). Your data stays as it is.",
  ai_upstream_error: "The AI service didn't respond properly. Please try again in a moment.",
  ai_upstream_timeout: "The AI service took too long. Please try again.",
  ai_invalid_response: "The AI gave an answer LIFEOS couldn't check, so it wasn't shown. Please try again.",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(req) });
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);

  const auth = await authenticate(req);
  if (!auth) return json(req, { error: "unauthorized" }, 401);
  const userId = auth.user.id;

  let body: { message?: unknown; conversationId?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    return json(req, { error: "invalid_json" }, 400);
  }
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message || message.length > MAX_MESSAGE) return json(req, { error: "invalid_message", max_length: MAX_MESSAGE }, 400);
  const conversationId = typeof body.conversationId === "string" ? body.conversationId : null;

  const profile = await loadProfile(auth.asUser, userId);
  if (!profile?.ai_enabled) {
    return json(req, { error: "ai_not_enabled", message: "Turn on LIFEOS Intelligence in Settings > Privacy first." }, 403);
  }

  const svc = admin();
  const hourAgo = new Date(Date.now() - 3600_000).toISOString();
  const dayAgo = new Date(Date.now() - 86400_000).toISOString();
  const [hourly, daily] = await Promise.all([
    svc.count("ai_messages", `user_id=eq.${userId}&role=eq.user&created_at=gte.${hourAgo}`),
    svc.count("ai_messages", `user_id=eq.${userId}&role=eq.user&created_at=gte.${dayAgo}`),
  ]);
  if (hourly >= HOURLY_LIMIT || daily >= DAILY_LIMIT) {
    return json(req, { error: "rate_limited", message: "You've reached the AI limit for now. Please try again later." }, 429, { "Retry-After": "3600" });
  }

  const urgent = URGENT.test(message);
  if (!Deno.env.get("OPENAI_API_KEY") && !urgent) {
    return json(req, { error: "ai_not_configured", message: MESSAGES.ai_not_configured }, 503);
  }

  // Conversation (must belong to the user).
  let convId = conversationId;
  let history: { role: "user" | "assistant"; content: string }[] = [];
  if (convId) {
    if (!/^[0-9a-f-]{36}$/i.test(convId)) return json(req, { error: "conversation_not_found" }, 404);
    const rows = await svc.select("ai_conversations", `id=eq.${convId}&user_id=eq.${userId}&select=id`);
    if (!rows.length) return json(req, { error: "conversation_not_found" }, 404);
    const past = await svc.select<{ role: "user" | "assistant"; content: string; structured: { error?: string } | null }>(
      "ai_messages",
      `conversation_id=eq.${convId}&user_id=eq.${userId}&select=role,content,structured&order=created_at.desc&limit=${HISTORY_MESSAGES}`,
    );
    // Our own "service failed" notes are not part of the conversation the model should see.
    history = past
      .reverse()
      .filter((m) => !(m.role === "assistant" && m.structured?.error))
      .map((m) => ({ role: m.role, content: m.content.slice(0, 1500) }));
  } else {
    const conv = await svc.insert<{ id: string }>("ai_conversations", { user_id: userId, title: message.slice(0, 80) });
    convId = conv.id;
  }
  await svc.insert("ai_messages", { user_id: userId, conversation_id: convId, role: "user", content: message });
  await svc.fetch(`/rest/v1/ai_conversations?id=eq.${convId}&user_id=eq.${userId}`, { method: "PATCH", body: JSON.stringify({ updated_at: new Date().toISOString() }) });

  let result: Record<string, unknown>;
  let usage: { prompt_tokens?: number; completion_tokens?: number } = {};
  let period: { from: string; to: string; label: string } | null = null;
  if (urgent) {
    result = ESCALATION;
  } else {
    const today = localDate(profile.timezone);
    // The period comes from this message, or from earlier questions in the conversation ("and the week before?").
    const range = parseQueryRange(message, today);
    period = range;
    const context = await buildContext(auth.asUser, profile, range, today, message);
    const out = await callModel([
      { role: "system", content: SYSTEM_PROMPT },
      ...history,
      { role: "user", content: `My LIFEOS data (JSON):\n${JSON.stringify(context)}\n\nMy question: ${message}` },
    ]);
    if (!out.ok) {
      // Keep the conversation consistent: a failed answer is recorded as a short assistant note.
      await svc.insert("ai_messages", { user_id: userId, conversation_id: convId, role: "assistant", content: MESSAGES[out.error] ?? "No answer.", structured: { error: out.error } });
      return json(req, { error: out.error, message: MESSAGES[out.error], conversationId: convId }, out.status);
    }
    result = { ...out.answer };
    usage = out.usage;
  }

  await svc.insert("ai_messages", {
    user_id: userId,
    conversation_id: convId,
    role: "assistant",
    content: String(result.answer ?? ""),
    structured: { ...result, period },
    model: urgent ? null : MODEL,
    tokens_in: usage.prompt_tokens ?? null,
    tokens_out: usage.completion_tokens ?? null,
  });

  return json(req, { conversationId: convId, ...result, period });
});
