// LIFEOS Intelligence briefings: a daily briefing (yesterday, in the context
// of the last 7 days) or a weekly summary (last full week vs the one before),
// stored in ai_insights. One per period: asking again returns the stored one
// unless `refresh` is set, which counts against a daily limit.
import { admin, authenticate, corsHeaders, json } from "../_shared/http.ts";
import { buildContext, callModel, loadProfile, MODEL, SYSTEM_PROMPT } from "../_shared/ai.ts";
import { addDays, localDate } from "../_shared/ai-logic.ts";

const DAILY_GENERATIONS = Number(Deno.env.get("LIFEOS_AI_BRIEFINGS_PER_DAY") ?? 6);

function periodFor(kind: "daily" | "weekly", today: string) {
  if (kind === "daily") {
    const day = addDays(today, -1);
    return { type: "daily_briefing", start: day, end: day, context: { from: addDays(today, -7), to: day, label: "the last 7 days" } };
  }
  const wd = new Date(`${today}T00:00:00Z`).getUTCDay();
  const monday = addDays(today, -((wd + 6) % 7));
  const start = addDays(monday, -7);
  return { type: "weekly_summary", start, end: addDays(start, 6), context: { from: addDays(start, -7), to: addDays(start, 6), label: "last week and the week before" } };
}

const PROMPTS = {
  daily_briefing: (p: { start: string }) =>
    `Write my daily briefing for ${p.start} (yesterday), using the last 7 days for context. In "answer", give 2-4 friendly sentences on how yesterday went. Highlights: up to 3 notable facts with numbers from the data. Suggestions: up to 3 small, specific things for today. If little was logged, say so kindly and suggest what to log.`,
  weekly_summary: (p: { start: string; end: string }) =>
    `Write my weekly summary for ${p.start} to ${p.end}, compared with the week before (both are in the data). In "answer", give a short overview. Highlights: what improved or changed, with numbers. Suggestions: up to 3 realistic focus points for this week. Celebrate progress; never shame.`,
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(req) });
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);
  const auth = await authenticate(req);
  if (!auth) return json(req, { error: "unauthorized" }, 401);
  const userId = auth.user.id;

  let body: { kind?: unknown; refresh?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    return json(req, { error: "invalid_json" }, 400);
  }
  if (body.kind !== "daily" && body.kind !== "weekly") return json(req, { error: "invalid_kind" }, 400);
  const kind = body.kind;

  const profile = await loadProfile(auth.asUser, userId);
  if (!profile?.ai_enabled) return json(req, { error: "ai_not_enabled", message: "Turn on LIFEOS Intelligence in Settings > Privacy first." }, 403);

  const today = localDate(profile.timezone);
  const p = periodFor(kind, today);
  const svc = admin();
  const existing = await svc.select<Record<string, unknown>>(
    "ai_insights",
    `user_id=eq.${userId}&insight_type=eq.${p.type}&period_start=eq.${p.start}&order=created_at.desc&limit=1&select=*`,
  );
  if (existing.length && body.refresh !== true) return json(req, { insight: existing[0], cached: true });

  const generated = await svc.count("ai_insights", `user_id=eq.${userId}&created_at=gte.${new Date(Date.now() - 86400_000).toISOString()}`);
  if (generated >= DAILY_GENERATIONS) {
    return json(req, { error: "rate_limited", message: "You've made several briefings today. Please try again tomorrow." }, 429, { "Retry-After": "3600" });
  }
  if (!Deno.env.get("OPENAI_API_KEY")) {
    return json(req, { error: "ai_not_configured", message: "LIFEOS Intelligence is not set up on this server yet (no AI key)." }, 503);
  }

  const context = await buildContext(auth.asUser, profile, p.context, today);
  const out = await callModel([
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: `My LIFEOS data (JSON):\n${JSON.stringify(context)}\n\n${PROMPTS[p.type as keyof typeof PROMPTS](p)}` },
  ]);
  if (!out.ok) return json(req, { error: out.error, message: "The briefing couldn't be made right now. Please try again later." }, out.status);

  if (existing.length) await svc.fetch(`/rest/v1/ai_insights?user_id=eq.${userId}&insight_type=eq.${p.type}&period_start=eq.${p.start}`, { method: "DELETE" });
  const insight = await svc.insert("ai_insights", {
    user_id: userId,
    insight_type: p.type,
    period_start: p.start,
    period_end: p.end,
    content: out.answer,
    model: MODEL,
  });
  return json(req, { insight, cached: false });
});
