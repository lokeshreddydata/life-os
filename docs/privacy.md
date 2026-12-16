# LIFEOS privacy & security

LIFEOS handles sensitive health data. These are the rules the code follows.

## Data ownership
- Every row belongs to one user (`user_id`), enforced by RLS on all tables and by composite foreign keys.
- Users can export everything (Settings → Export) and delete their account (cascade delete of all rows and stored files).
- No sample or fake data is ever inserted. `seed.sql` is empty of user data.

## Authentication & sessions
- Supabase email/password auth, minimum 8 characters. Server code validates JWTs with `getClaims()`, never trusting cookies alone.
- Web sessions live in HTTP cookies managed by `@supabase/ssr`; the proxy refreshes them per request.
- Mobile sessions are stored in the Android Keystore / iOS Keychain via `expo-secure-store`.
- Password reset responses don't reveal whether an account exists.

## Secrets
- Only publishable keys are in client env vars (`NEXT_PUBLIC_*`, `EXPO_PUBLIC_*`).
- `SUPABASE_SERVICE_ROLE_KEY` and `OPENAI_API_KEY` exist only as Edge Function secrets.

## Health records
- Private `health-records` bucket; objects must be under `<user_id>/`; access via short-lived signed URLs only; MIME and size restricted.

## AI
- Opt-in (`profiles.ai_enabled`, default off). Journals need a second explicit opt-in (`ai_include_journal`), and even then only up to 10 short excerpts are sent, only for questions about the journal or feelings.
- Minimal data: per-day numbers for the period asked about (empty days left out), habit and goal names, targets. No names, email, meal text, notes, records or files.
- Conversations and briefings are stored per user under RLS; users can delete them, and they are removed with the account.
- Per-user rate limits; structured JSON output; system prompt forbids diagnosis, prescriptions, treatment changes and detox/withdrawal advice; urgent symptoms are escalated to emergency services without a model call.

## Tone
- Skipped / N/A habit days are never counted as failures. Relapses are recorded without judgement. BMI is labelled as a screening measurement, not a diagnosis.

## Web hardening
- Security headers (`X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`), no `X-Powered-By`, `robots: noindex`.
- Open-redirect protection on `next` parameters.

## Still to do (Phase 6)
- Content Security Policy, audit logging, automated dependency scanning, penetration-style RLS review against the hosted project, MFA option.

## Reminders and Health Connect
- Reminders are local notifications scheduled on the phone. No push service or device token is used.
- Health Connect is off until the user connects it on their phone and allows data types in Android's own permission screen. LIFEOS only reads, never writes. The database refuses imports while the integration isn't connected. Disconnecting stops imports; imported data can be deleted separately, and it is included in the data export and removed with the account.
