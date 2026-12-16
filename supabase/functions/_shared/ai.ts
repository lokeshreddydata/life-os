// Server-side AI plumbing shared by ai-assistant and ai-briefing.
import type { Rest } from "./http.ts";
import { compactRows, metricStats, validateAnswer, type AiAnswer, type MetricRow, type QueryRange } from "./ai-logic.ts";

export const MODEL = Deno.env.get("OPENAI_MODEL") ?? "gpt-6-luna";
// Any OpenAI-compatible endpoint; also lets tests point at a local stub.
const BASE_URL = (Deno.env.get("OPENAI_BASE_URL") ?? "https://api.openai.com/v1").replace(/\/+$/, "");

export const SYSTEM_PROMPT = `You are LIFEOS Intelligence, a supportive personal health and habit assistant.
Rules you must always follow:
- Use ONLY the user's data provided in the context. Never invent measurements, dates or numbers. Prefer the precomputed "stats" over your own arithmetic.
- If data is missing or sparse for the period asked about, say so plainly and explain the uncertainty. Missing days are unknown, not zero.
- Nutrition values may be estimates; say so when you use them.
- You are not a doctor. Never diagnose, never prescribe or recommend medication or dosages, never suggest changing treatment. Suggest talking to a healthcare professional when relevant (set safety_flag to "see_professional").
- If something sounds urgent, tell the user to contact emergency services and set safety_flag to "urgent".
- For alcohol, smoking or substance topics: be non-judgemental and never give withdrawal or detox instructions; suggest professional support.
- Be warm, concise and practical. Never shame the user for setbacks or missing data.
- In data_used, list which data you relied on (for example "sleep, Dec 1-14").
Respond as JSON matching the provided schema.`;

export const RESPONSE_SCHEMA = {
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

export interface AiProfile {
  timezone: string;
  unit_system: string;
  ai_enabled: boolean;
  ai_include_journal: boolean;
  water_target_ml: number | null;
  sleep_target_minutes: number | null;
  step_target: number | null;
  exercise_target_minutes: number | null;
  calorie_target: number | null;
  protein_target_g: number | null;
}

export async function loadProfile(asUser: Rest, userId: string): Promise<AiProfile | null> {
  const [p] = await asUser.select<AiProfile>(
    "profiles",
    `id=eq.${userId}&select=timezone,unit_system,ai_enabled,ai_include_journal,water_target_ml,sleep_target_minutes,step_target,exercise_target_minutes,calorie_target,protein_target_g`,
  );
  return p ?? null;
}

/**
 * The minimised context for a date range: per-day (or weekly) aggregates,
 * per-metric stats, targets, active habit names and goal titles. No
 * notes, meal descriptions or health record files; journal text only with
 * the separate journal permission and a question about it.
 */
/** Journal text is only sent when the user allowed it and the question is about it. */
export const JOURNAL_QUESTION = /\b(journal|wrote|writing|diary|feel|feeling|felt|emotion|grateful|gratitude|reflect)/i;

export async function buildContext(asUser: Rest, profile: AiProfile, range: QueryRange, today: string, question = "") {
  const res = await asUser.fetch("/rest/v1/rpc/daily_metrics", { method: "POST", body: JSON.stringify({ p_from: range.from, p_to: range.to }) });
  if (!res.ok) throw new Error(`daily_metrics failed: ${res.status}`);
  const rows = (await res.json()) as MetricRow[];
  const [habits, goals] = await Promise.all([
    asUser.select("habits", "is_archived=eq.false&select=name,category,frequency&limit=50"),
    asUser.select("goals", "status=eq.active&select=title,progress_pct,target_date&limit=20"),
  ]);
  const { granularity, rows: data } = compactRows(rows);
  const journal =
    profile.ai_include_journal && JOURNAL_QUESTION.test(question)
      ? (
          await asUser.select<{ entry_date: string; kind: string; body: string }>(
            "journals",
            `entry_date=gte.${range.from}&entry_date=lte.${range.to}&select=entry_date,kind,body&order=entry_date.desc&limit=10`,
          )
        ).map((j) => ({ date: j.entry_date, kind: j.kind, text: j.body.slice(0, 500) }))
      : undefined;
  const { ai_enabled: _ignored, ai_include_journal: _j, timezone: _tz, ...targets } = profile;
  return {
    today,
    period: { from: range.from, to: range.to, label: range.label, days: rows.length },
    units: "Stored values are metric: minutes, ml, kg, kcal. Mood, stress and energy are 1-5. habit_done_pct is the share of habit check-ins marked done that day.",
    user_prefers: profile.unit_system,
    targets,
    stats: metricStats(rows),
    granularity,
    data,
    active_habits: habits,
    active_goals: goals,
    ...(journal ? { journal_entries: journal } : {}),
    notes: "Days missing from data had nothing logged; they are unknown, not zero.",
  };
}

export type ModelResult = { ok: true; answer: AiAnswer; usage: { prompt_tokens?: number; completion_tokens?: number } } | { ok: false; status: number; error: string };

export async function callModel(messages: { role: "system" | "user" | "assistant"; content: string }[]): Promise<ModelResult> {
  const apiKey = Deno.env.get("OPENAI_API_KEY");
  if (!apiKey) return { ok: false, status: 503, error: "ai_not_configured" };
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: MODEL, messages, response_format: { type: "json_schema", json_schema: RESPONSE_SCHEMA } }),
      signal: AbortSignal.timeout(45_000),
    });
  } catch {
    return { ok: false, status: 504, error: "ai_upstream_timeout" };
  }
  if (!res.ok) return { ok: false, status: 502, error: "ai_upstream_error" };
  const payload = await res.json();
  let parsed: unknown;
  try {
    parsed = JSON.parse(payload.choices?.[0]?.message?.content ?? "");
  } catch {
    return { ok: false, status: 502, error: "ai_invalid_response" };
  }
  const answer = validateAnswer(parsed);
  if (!answer) return { ok: false, status: 502, error: "ai_invalid_response" };
  return { ok: true, answer, usage: payload.usage ?? {} };
}
