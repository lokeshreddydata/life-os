# LIFEOS API

LIFEOS has no custom REST server. Clients use:

1. **Supabase Auth** for sign-up/sign-in/reset.
2. **PostgREST** through `supabase-js`, wrapped by `@lifeos/database`. RLS limits every query to the caller.
3. **Edge Functions** for privileged or secret-bearing work.

All Edge Functions require `Authorization: Bearer <user access token>` and accept `POST` (plus CORS preflight). Browser origins must be listed in `LIFEOS_ALLOWED_ORIGINS`.

## `POST /functions/v1/export-data`

Returns every row the user owns (all 23 tables) as JSON. Runs with the user's JWT so RLS applies. Response includes `Content-Disposition` for download. Web wraps it at `GET /settings/export`.

## `POST /functions/v1/delete-account`

Body: `{ "confirm": "DELETE" }`. Removes the user's files in `health-records/<uid>/`, then deletes the auth user (cascade deletes all rows). Responses: `200 {deleted:true}`, `400 confirmation_required`, `401 unauthorized`.

## `POST /functions/v1/ai-assistant`

Body: `{ "message": string (≤ 2000), "conversationId"?: uuid }`

Response (structured):
```json
{
  "conversationId": "uuid",
  "answer": "…",
  "highlights": ["…"],
  "suggestions": ["…"],
  "data_used": ["…"],
  "uncertainty": "…",
  "safety_flag": "none | see_professional | urgent",
  "period": { "from": "2026-12-01", "to": "2026-12-16", "label": "this month" }
}
```

Errors: `401 unauthorized`, `403 ai_not_enabled` (user hasn't opted in), `429 rate_limited` (default 20/hour, 100/day), `404 conversation_not_found`, `503 ai_not_configured` (no `OPENAI_API_KEY`), `502 ai_upstream_error` / `ai_invalid_response`, `504 ai_upstream_timeout`. Every error body has `error` (code) and `message` (text to show).

Data sent to OpenAI: targets, per-day numbers for the period in the question from `daily_metrics` (weekly averages over 92 days), statistics over logged days, active habit and goal names. Journal entries only with the separate journal opt-in and a journal-related question. Never meal text, notes, medical records, files, name or email. Messages that mention urgent symptoms get an escalation answer without calling the model.

## `POST /functions/v1/ai-briefing`

Body: `{ "kind": "daily" | "weekly", "refresh"?: boolean }`. Returns `{ insight, cached }`, where `insight` is the `ai_insights` row (content has the same fields as an assistant answer). The stored insight for the period is returned unless `refresh` is true. Errors as above, plus `429 rate_limited` after `LIFEOS_AI_BRIEFINGS_PER_DAY` (default 6) new briefings a day.

## Web server actions (Next.js)

Located in `apps/web/src/actions/`: `auth.ts` (sign in/up/out, reset), `onboarding.ts`, `habits.ts`, `tracking.ts` (habit status, water, weight, steps, exercise, sleep, mood, tasks), `profile.ts` (settings, delete account), `ai.ts` (ask, briefing, delete conversation). Each re-reads the session, validates with Zod and calls `@lifeos/database`.
