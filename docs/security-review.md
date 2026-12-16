# Security review (Phase 6, 2026-12-16)

What was checked in code and by tests, and what is still open. "Tested" means an automated test in this repo covers it.

## Checked

| Area | Finding | Status |
| --- | --- | --- |
| Row Level Security | Every table in `public` has RLS on (pgTAP asserts this for all tables, so a new table without RLS fails the tests). Every user-owned table limits rows to `auth.uid()`. | ✅ tested |
| Writes the user must not make | `ai_insights`, `ai_messages` are insert-only for Edge Functions; `health_metrics` can't be updated (history is never rewritten). | ✅ tested |
| Database functions | `daily_metrics` and `import_health_connect` run as the caller (RLS applies), with an empty `search_path`, and are not callable by `anon`. | ✅ tested |
| Health Connect consent | Import is refused unless the user's own integration is `connected`; disconnecting stops imports at once; imported rows can be deleted without touching manual entries. | ✅ tested |
| Web Content Security Policy | Per-request nonce with `strict-dynamic` for scripts, no `unsafe-eval` in production, `object-src 'none'`, `frame-ancestors 'none'`, `form-action 'self'`, `connect-src` limited to the site and the Supabase API. Inline style attributes are allowed (charts need them; they can't run code). | ✅ tested (headers, nonce rotation, no violations on main pages) |
| Other headers | HSTS, `X-Frame-Options: DENY` (record file route `SAMEORIGIN` for its preview), `nosniff`, strict referrer policy, `Cross-Origin-Opener-Policy`, restrictive `Permissions-Policy`, no `X-Powered-By`. | ✅ tested |
| Secrets | Service role and OpenAI keys only exist as Edge Function secrets; the web and mobile apps only have the publishable key. No keys in the repo. | ✅ reviewed |
| AI endpoints | Sign-in, consent, per-user hourly and daily limits, briefing limit, input length limits, strict JSON output. | ✅ tested |
| Health record files | Private bucket, per-user folder, type sniffed from content, size limit, streamed through the app on web, 60-second signed URLs on mobile, removed with the account. | ✅ tested |
| Notifications | Local notifications only: no push server, no device token stored, nothing about the user leaves the phone to deliver a reminder. | ✅ reviewed |
| Server actions | Each re-reads the session, validates input with Zod and checks ids before use. | ✅ reviewed |

## Open (needs the hosted setup or a decision)

- **Auth rate limits and leaked-password protection**: Supabase Auth's own limits apply; review them in the hosted project's settings (Phase 7).
- **MFA**: not offered yet.
- **Data export** (`export-data`) has no per-user rate limit. It only returns the caller's own rows; add a limit if abuse shows up.
- **Dependency scanning** (Dependabot or similar) and an external penetration test against the hosted project.
- **Real Android device**: notifications, Health Connect permissions and sync have only been checked by unit and database tests, a web build of the screens and `expo prebuild` (manifest permissions, min SDK 26). Not yet on a phone.
