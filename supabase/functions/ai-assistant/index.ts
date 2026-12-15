// LIFEOS Intelligence: server-side AI orchestration.
//
// Security and privacy rules enforced here:
// - The OpenAI key lives only in Edge Function secrets (OPENAI_API_KEY).
// - The user must have opted in (profiles.ai_enabled).
// - Rate limited per user (hourly + daily).
// - Only aggregated, minimised data is sent: daily summaries and habit names.
//   Journals, health record files and notes are never sent.
// - Urgent symptoms are answered with an escalation message, not a model call.
// - The model must answer in structured JSON and is instructed never to
//   diagnose, prescribe, or change treatment.
import { admin, authenticate, corsHeaders, json, type Rest } from "../_shared/http.ts";

const HOURLY_LIMIT = Number(Deno.env.get("LIFEOS_AI_HOURLY_LIMIT") ?? 20);
const DAILY_LIMIT = Number(Deno.env.get("LIFEOS_AI_DAILY_LIMIT") ?? 100);
const MODEL = Deno.env.get("OPENAI_MODEL") ?? "gpt-5-mini";
const MAX_MESSAGE = 2000;

const URGENT =
  /\b(chest pain|can'?t breathe|cannot breathe|short(ness)? of breath|stroke|faint(ed|ing)?|seizure|overdose|suicid|kill myself|end my life|self[- ]harm|severe bleeding|anaphyla)/i;

const ESCALATION = {
  answer:
    "This sounds like it could be urgent. Please contact your local emergency number or go to the nearest emergency department now. If you are thinking about harming yourself, please reach out to a crisis line or someone you trust right away. LIFEOS can't assess emergencies, but you deserve immediate support from a person who can help.",
  highlights: [],
  suggestions: ["Contact emergency services or a crisis line now."],
  data_used: [],
  uncertainty: "LIFEOS does not assess medical emergencies.",
  safety_flag: "urgent",
};

const SYSTEM_PROMPT = `You are LIFEOS Intelligence, a supportive personal health and habit assistant.
Rules you must always follow:
- Use ONLY the user's data provided in the context. Never invent measurements, dates or numbers.
- If data is missing or sparse, say so and explain the uncertainty.
- Distinguish measured values from estimated ones (estimated values are labelled).
- You are not a doctor. Never diagnose, never prescribe or recommend medication or dosages, never suggest changing treatment. Suggest talking to a healthcare professional when relevant.
- For alcohol, smoking or substance topics: be non-judgemental and never give withdrawal or detox instructions; suggest professional support.
- Be warm, concise and practical. No shaming language about setbacks.
Respond as JSON matching the provided schema.`;

const RESPONSE_SCHEMA = {
  name: "lifeos_answer",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["answer", "highlights", "suggestions", "data_used", "uncertainty", "safety_flag"],
    properties: {
      answer: { type: "string" },
      highlights: { type: "array", items: { type: "string" } },
      suggestions: { type: "array", items: { type: "string" } },
      data_used: { type: "array", items: { type: "string" } },
      uncertainty: { type: "string" },
      safety_flag: { type: "string", enum: ["none", "see_professional", "urgent"] },
    },
  },
};

async function buildContext(asUser: Rest, userId: string) {
  const since = new Date(Date.now() - 35 * 86400000).toISOString().slice(0, 10);
  const [profile, summaries, habits] = await Promise.all([
    asUser.select(
      "profiles",
      `id=eq.${userId}&select=unit_system,timezone,water_target_ml,sleep_target_minutes,step_target,exercise_target_minutes,calorie_target,protein_target_g,fitness_goals`,
    ),
    asUser.select(
      "daily_summaries",
      `summary_date=gte.${since}&order=summary_date&select=summary_date,score,habit_completion_pct,water_ml,sleep_minutes,steps,exercise_minutes,mood`,
    ),
    asUser.select("habits", "is_archived=eq.false&select=name,category,frequency"),
  ]);
  return {
    targets: profile[0] ?? null,
    daily_summaries_last_35_days: summaries,
    active_habits: habits,
    notes:
      "Daily summaries are computed from the user's own logs. Null means not logged (not zero). Nutrition values, when present, are estimates.",
  };
}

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

  // Consent check.
  const [profile] = await auth.asUser.select<{ ai_enabled: boolean }>("profiles", `id=eq.${userId}&select=ai_enabled`);
  if (!profile?.ai_enabled) {
    return json(req, { error: "ai_not_enabled", message: "Turn on LIFEOS Intelligence in Settings > Privacy first." }, 403);
  }

  const svc = admin();

  // Rate limiting (per user, based on stored user messages).
  const hourAgo = new Date(Date.now() - 3600_000).toISOString();
  const dayAgo = new Date(Date.now() - 86400_000).toISOString();
  const [hourly, daily] = await Promise.all([
    svc.count("ai_messages", `user_id=eq.${userId}&role=eq.user&created_at=gte.${hourAgo}`),
    svc.count("ai_messages", `user_id=eq.${userId}&role=eq.user&created_at=gte.${dayAgo}`),
  ]);
  if (hourly >= HOURLY_LIMIT || daily >= DAILY_LIMIT) {
    return json(req, { error: "rate_limited", message: "You've reached the AI limit for now. Please try again later." }, 429, { "Retry-After": "3600" });
  }

  const apiKey = Deno.env.get("OPENAI_API_KEY");
  const urgent = URGENT.test(message);
  if (!apiKey && !urgent) {
    return json(req, { error: "ai_not_configured", message: "LIFEOS Intelligence is not configured on this server (OPENAI_API_KEY missing)." }, 503);
  }

  // Conversation (must belong to the user).
  let convId = conversationId;
  if (convId) {
    if (!/^[0-9a-f-]{36}$/i.test(convId)) return json(req, { error: "conversation_not_found" }, 404);
    const rows = await svc.select("ai_conversations", `id=eq.${convId}&user_id=eq.${userId}&select=id`);
    if (!rows.length) return json(req, { error: "conversation_not_found" }, 404);
  } else {
    const conv = await svc.insert<{ id: string }>("ai_conversations", { user_id: userId, title: message.slice(0, 80) });
    convId = conv.id;
  }
  await svc.insert("ai_messages", { user_id: userId, conversation_id: convId, role: "user", content: message });

  let result: Record<string, unknown>;
  let usage: { prompt_tokens?: number; completion_tokens?: number } = {};
  if (urgent) {
    result = ESCALATION;
  } else {
    const context = await buildContext(auth.asUser, userId);
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: `My LIFEOS data (JSON):\n${JSON.stringify(context)}\n\nMy question: ${message}` },
        ],
        response_format: { type: "json_schema", json_schema: RESPONSE_SCHEMA },
      }),
    });
    if (!res.ok) return json(req, { error: "ai_upstream_error", status: res.status }, 502);
    const payload = await res.json();
    usage = payload.usage ?? {};
    try {
      result = JSON.parse(payload.choices?.[0]?.message?.content ?? "{}");
    } catch {
      return json(req, { error: "ai_invalid_response" }, 502);
    }
  }

  await svc.insert("ai_messages", {
    user_id: userId,
    conversation_id: convId,
    role: "assistant",
    content: String(result.answer ?? ""),
    structured: result,
    model: urgent ? null : MODEL,
    tokens_in: usage.prompt_tokens ?? null,
    tokens_out: usage.completion_tokens ?? null,
  });

  return json(req, { conversationId: convId, ...result });
});
