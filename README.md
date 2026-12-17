# LIFEOS

**Take Control. Track Progress. Transform Life.**

LIFEOS is a private, AI-ready personal operating system for habits, health, sleep, nutrition, mental wellness and goals. One Supabase backend serves a Next.js web app and an Expo (React Native) Android app.

> Status: **Phases 1–4 complete**: setup, auth, database, design system, dashboard, habits, health tracking, nutrition, discipline trackers, goals, journal, analytics, reports with PDF/CSV export, and private health records. See [Roadmap](#roadmap) for what is next.

## Monorepo layout

```
lifeos/
├── apps/
│   ├── web/                 Next.js 16 (App Router) + Tailwind v4 + Recharts
│   └── mobile/              Expo SDK 58 + Expo Router + NativeWind
├── packages/
│   ├── types/               Generated Supabase types + domain constants
│   ├── validation/          Zod schemas shared by web, mobile and functions
│   ├── business-logic/      Score, BMI, sleep, habit scheduling/streaks, dates, briefing
│   ├── database/            Typed data-access layer used by both apps
│   └── shared-ui/           Design tokens (light/dark), tokens.css, NativeWind preset
├── supabase/
│   ├── migrations/          6 SQL migrations (22 tables + RLS + storage)
│   ├── functions/           Edge Functions: ai-assistant, export-data, delete-account
│   ├── tests/database/      pgTAP tests (RLS, constraints)
│   ├── config.jsonc
│   └── seed.sql             Intentionally empty of user data
└── docs/                    architecture.md, database.md, api.md, privacy.md
```

## Requirements

- Node.js ≥ 20.19 (developed on 22), pnpm 10 (`corepack enable`)
- Docker (for the local Supabase stack) and the Supabase CLI (`npm i -g supabase`)
- Android: Android Studio emulator or a phone with a development build; EAS CLI for cloud builds

## Getting started (local)

```bash
pnpm install
pnpm db:start                 # starts local Supabase in Docker, applies migrations
supabase status -o env        # shows API_URL, PUBLISHABLE_KEY, ANON_KEY
```

Create env files from the examples and paste the values:

| File | Variables |
| --- | --- |
| `apps/web/.env.local` | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL` |
| `apps/mobile/.env` | `EXPO_PUBLIC_SUPABASE_URL` (use `http://10.0.2.2:54321` on the Android emulator, or your LAN IP on a phone), `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `EXPO_PUBLIC_SITE_URL` |
| `supabase/functions/.env` | `OPENAI_API_KEY` (optional), `OPENAI_MODEL`, rate limits, allowed origins |

Secrets (`SUPABASE_SERVICE_ROLE_KEY`, `OPENAI_API_KEY`) are only ever used inside Edge Functions. They never go in `NEXT_PUBLIC_*` or `EXPO_PUBLIC_*` variables.

### Run the web app

```bash
supabase functions serve      # export / delete-account / AI endpoints (separate terminal)
pnpm dev:web                  # http://localhost:3000
# production build
pnpm build:web && pnpm --filter @lifeos/web start
```

### Run on Android

```bash
cd apps/mobile
npx expo start                # press "a" for the Android emulator
# or a full native dev build (needed for SecureStore etc. outside Expo Go)
npx expo run:android
# cloud builds with EAS
npx eas-cli@latest build --platform android --profile preview
```

### Tests

```bash
pnpm test                     # unit tests (business-logic, validation, shared-ui)
pnpm db:test                  # pgTAP: RLS isolation + constraints (needs db:start)
SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_ANON_KEY=... pnpm test:integration   # live data-flow tests
pnpm typecheck && pnpm lint
pnpm --filter @lifeos/web test:e2e          # browser smoke test against a running web app (CHROME_PATH optional)
pnpm --filter @lifeos/web test:e2e:health   # Phase 2 health screens browser test
pnpm --filter @lifeos/web test:e2e:lifestyle # Phase 3 nutrition/discipline/goals/journal browser test
pnpm --filter @lifeos/web test:e2e:analytics # Phase 4 analytics/reports/records browser test
node scripts/openai-stub.mjs &               # local stand-in for OpenAI (no key, no network)
pnpm --filter @lifeos/web test:e2e:ai        # Phase 5 AI chat/briefings test (functions served against the stub, see docs/architecture.md)
pnpm --filter @lifeos/web test:e2e:reminders # Phase 6 reminders, quiet hours, Health Connect card, CSP
```

## What works today

- **Auth** (web + mobile): email sign-up, sign-in, sign-out, password reset (email link → web), session persistence (cookies on web, OS keystore on Android), route protection.
- **Onboarding**: name (required); date of birth, height, weight optional; units; timezone (auto-detected); sleep, water, step and exercise targets; fitness goals; starter habits.
- **Home dashboard**: greeting by local time, date, rule-based daily briefing, daily LIFEOS score with category breakdown and explanation, habit completion %, weight (+change), BMI (screening disclaimer), water, sleep, steps, exercise, mood, today's habits with Done/Partly/Skip/N/A and streaks, quick logging, today's goals/tasks, weekly performance chart. Empty states for new accounts. Every number comes from the database.
- **Habits**: create, edit, archive/restore, delete; daily / specific weekdays / N times per week / every N days; categories; reminder time (stored; push delivery in Phase 6); streaks; 30-day history and completion rate; duplicate protection.
- **Health** (web + mobile): Health hub plus Sleep, Hydration, Weight, Activity, Vitals (blood pressure, resting heart rate, with safety prompts for very high readings), Body measurements and Mental wellness screens with 7/30/90-day charts, averages from logged days only, target counts, sleep timing and consistency, weight change and 7-day average, mood/energy/stress trends, backdated entries (up to a year), and delete for any entry.
- **Nutrition** (web + mobile): log meals with optional calories and macros, today's totals against targets (unknown calories are shown as unknown, not zero), 7-day calorie chart, delete.
- **Discipline** (web + mobile): trackers to stop, cut down or just track (screen time, alcohol, smoking, cannabis, other habits), streaks, good days, 30-day chart, setbacks recorded without shame, safety notes without withdrawal advice, pause/delete.
- **Goals** (web + mobile): weekly, monthly or long-term goals linked to habits, progress you set yourself with a suggestion from linked habits, complete/pause, delete.
- **Journal** (web + mobile): private journal and gratitude entries, search, edit (web), writing streak.
- **Analytics** (web + mobile): 7 days to 1 year or a custom range, ten metrics with charts, logged-day counts and change vs the previous period; CSV download.
- **Reports** (web + mobile): weekly and monthly reports with highlights, numbers vs the period before, habits and more; download as PDF or CSV (mobile: share sheet).
- **Health records** (web + mobile): upload PDFs, photos and text files (checked by content, up to 25 MB) to private storage, search, filter by type, tags, preview, download, edit details, delete.
- **LIFEOS Intelligence** (web + mobile, opt-in): ask questions about your own data in plain language ("How did I sleep last month?", "water in May", "past 2 weeks"); answers show the period and data they used, highlights, suggestions and uncertainty. Conversations are kept, can be reopened and deleted. Daily briefing (yesterday) and weekly summary (last full week vs the week before) are stored and refreshable. Urgent symptoms get an emergency message without calling the AI; no diagnosis, prescriptions or withdrawal advice.
- **Reminders** (web + mobile): water, exercise, meals, sleep, morning and evening routines, daily review and custom reminders on chosen days, optionally repeating (e.g. every 2 hours until 20:00); habit reminders from each habit's time; quiet hours and a daily limit; preview of what's coming up. The Android app schedules them as local notifications after you allow notifications.
- **Android Health Connect** (mobile, opt-in, read only): imports steps, sleep, weight, resting heart rate and workouts you allow; skips records it already has; disconnect any time; delete imported data without touching manual entries. Needs the LIFEOS Android build (not Expo Go); not yet tested on a phone.
- **Settings** (web): profile, units, timezone, theme, targets, score weights, AI consent, JSON data export, account deletion.
- **Mobile**: Home, Habits (+ form), Health (sleep, water, weight, mood, activity, vitals and body with charts and history), AI (chat, conversations, briefings), Nutrition, Discipline, Goals, Journal, Analytics, Reports and Health records screens, Reminders, Health Connect, Profile (privacy, sign out, delete account). Light and dark follow the device.
- **Edge Functions**: `export-data`, `delete-account`, `ai-assistant` and `ai-briefing` (consent check, per-user rate limits, data minimisation, urgent-symptom escalation, structured JSON). AI needs `OPENAI_API_KEY`; without it the functions return a clear 503. Tested only against a local stub so far, not the real OpenAI API.

## Roadmap

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Setup, architecture, auth, database, design system | ✅ done |
| 2 | Dashboard, habits, Sleep/Hydration/Weight/Mood/Activity/Vitals/Body screens with charts | ✅ done |
| 3 | Nutrition, discipline trackers, goals with linked habits, journal & gratitude (workouts on the Activity screen) | ✅ done |
| 4 | Analytics (7d → 1y, custom), weekly/monthly reports, PDF/CSV export, health records | ✅ done (Health Connect moved to 6) |
| 5 | AI chat (web + mobile), conversation history, daily/weekly briefings, date-range questions | ✅ done (real OpenAI untested) |
| 6 | Reminders and notifications, Health Connect, security review | ✅ done (Android device untested) |
| 7 | CI, deploy workflows (Supabase, Android), Vercel setup, deployment guide | ✅ ready; needs your accounts ([docs/deploy.md](docs/deploy.md)) |

See [docs/architecture.md](docs/architecture.md) for details and the remaining-work list, and [docs/deploy.md](docs/deploy.md) to put LIFEOS online.
