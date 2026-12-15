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
  "safety_flag": "none | see_professional | urgent"
}
```

Errors: `401 unauthorized`, `403 ai_not_enabled` (user hasn't opted in), `429 rate_limited` (default 20/hour, 100/day), `503 ai_not_configured` (no `OPENAI_API_KEY`), `502 ai_upstream_error`.

Data sent to OpenAI: targets, the last 35 `daily_summaries` rows (score, habit %, water, sleep, steps, exercise, mood) and active habit names/categories. Never journals, notes, medical records or files. Messages that mention urgent symptoms get an escalation answer without calling the model.

## Web server actions (Next.js)

Located in `apps/web/src/actions/`: `auth.ts` (sign in/up/out, reset), `onboarding.ts`, `habits.ts`, `tracking.ts` (habit status, water, weight, steps, exercise, sleep, mood, tasks), `profile.ts` (settings, delete account). Each re-reads the session, validates with Zod and calls `@lifeos/database`.
