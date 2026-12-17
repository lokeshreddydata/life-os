# Deploying LIFEOS

LIFEOS has three parts to deploy: the database and Edge Functions on Supabase, the web app on Vercel, and the Android app built by Expo (EAS). Each needs your own account, so these steps are done by you once. After that, deploys are one click in GitHub Actions.

Do this after the phase pull requests are merged into `main`. Allow about an hour the first time.

## 0. What you need

| Account | Free tier is enough to start | Used for |
| --- | --- | --- |
| [Supabase](https://supabase.com) | yes | database, sign-in, file storage, Edge Functions |
| [Vercel](https://vercel.com) | yes (Hobby is for personal, non-commercial use) | web app |
| [Expo](https://expo.dev) | yes (limited build minutes) | Android builds |
| [OpenAI](https://platform.openai.com) | pay as you go | LIFEOS Intelligence (optional; without a key the AI says it isn't set up) |
| [Google Play Console](https://play.google.com/console) | one-time fee | only to publish on the Play Store |

## 1. Supabase project

1. Create a project. Pick the region closest to your users and save the **database password**.
2. Note the **project ref** (the `xxxx` in `https://xxxx.supabase.co`), the **Project URL** and the **publishable key** (Project Settings → API Keys).
3. Create an **access token**: Account → Access Tokens.
4. Authentication → URL Configuration:
   - Site URL: your web address, e.g. `https://lifeos.vercel.app` (fill in after step 3 if you don't know it yet).
   - Redirect URLs: `https://<your web address>/**` and `lifeos://**`.
5. Authentication → Emails: the built-in email sender is limited to a few emails an hour and only for testing. Before inviting other people, set up your own SMTP (Authentication → Emails → SMTP Settings).
6. Authentication → Sign In / Providers → Email: keep "Confirm email" on.

## 2. GitHub secrets

In the repository: Settings → Secrets and variables → Actions → New repository secret. Create an environment called `production` (Settings → Environments) and add these as environment secrets:

| Secret | Value |
| --- | --- |
| `SUPABASE_ACCESS_TOKEN` | the access token from step 1.3 |
| `SUPABASE_PROJECT_REF` | the project ref |
| `SUPABASE_DB_PASSWORD` | the database password |
| `LIFEOS_ALLOWED_ORIGINS` | your web address, e.g. `https://lifeos.vercel.app` (comma-separate several) |
| `OPENAI_API_KEY` | optional, your OpenAI key |
| `OPENAI_MODEL` | optional, defaults to `gpt-6-luna`; set it to a model your OpenAI account can use |

Then run **Actions → Deploy Supabase → Run workflow**. The first run is a dry run that lists the migrations it would apply. Run it again with "dry run" unticked to apply the migrations, set the function secrets and deploy the four Edge Functions (`ai-assistant`, `ai-briefing`, `export-data`, `delete-account`).

Migrations only add; they never drop user data. Re-running the workflow applies only new migrations.

## 3. Web app on Vercel

1. Add New → Project → import the `life-os` GitHub repository.
2. Root Directory: `apps/web`. Framework: Next.js (detected). Leave the build and install commands empty; Vercel detects pnpm from the lockfile.
3. Environment variables (Production and Preview):
   - `NEXT_PUBLIC_SUPABASE_URL`: the Project URL
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: the publishable key
   - `NEXT_PUBLIC_SITE_URL`: the web address, e.g. `https://lifeos.vercel.app`
4. Deploy. Every push to `main` then redeploys, and pull requests get preview links.
5. Put the final address into Supabase (step 1.4) and `LIFEOS_ALLOWED_ORIGINS` (step 2), and run Deploy Supabase again if it changed.

No secret keys go to Vercel: the web app only uses the publishable key, and Row Level Security protects the data.

## 4. Android app (EAS)

1. On expo.dev, create a project named `lifeos` and copy its **project ID**. Create an **access token** (Account settings → Access tokens).
2. Add repository secrets `EXPO_TOKEN` and `EAS_PROJECT_ID`.
3. In the Expo project → Environment variables, add for the `preview` and `production` environments:
   - `EXPO_PUBLIC_SUPABASE_URL`: the Project URL
   - `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: the publishable key
   - `EXPO_PUBLIC_SITE_URL`: the web address
4. Run **Actions → Android build → Run workflow** with profile `preview`. The build runs on Expo's servers (about 15 to 30 minutes); the link appears on expo.dev under Builds. Install the APK on your phone to test.
5. When ready for the Play Store, run it with `production` to get an `.aab`, then upload it in Play Console. Health Connect needs the **health apps declaration** in Play Console (Policy → App content) listing the read permissions: steps, sleep, weight, resting heart rate, exercise. Google's review can take about a week.

## 5. After deploying: checks

1. Open the web address, sign up with a real email, confirm it, finish onboarding.
2. Log water, a habit check-in and a weight; open Analytics and Reports; download the CSV and PDF.
3. Upload a small PDF to Health records, open it, delete it.
4. If you set an OpenAI key: turn on LIFEOS Intelligence in Settings and ask "How much water did I drink today?". This is the first test against the real OpenAI API. If it fails, check the function logs in Supabase (Edge Functions → ai-assistant → Logs); a wrong model name shows as `ai_upstream_error`.
5. On the phone (preview APK): sign in, allow notifications in Profile → Reminders, add a reminder two minutes ahead and lock the phone. Then Profile → Connected apps → Connect Health Connect, allow a few types, and check that steps or sleep appear in Health.
6. Settings → Your data → "Export all data (JSON)" downloads a file. Delete a test account to check the account and its files are removed.

The browser tests can also run against the live site, but they create accounts and need email confirmation turned off, so use them only on a separate staging project: `BASE_URL=https://staging.example.com node apps/web/e2e/smoke.mjs`.

## Continuous integration

`.github/workflows/ci.yml` runs on every pull request and push to `main`: typecheck, lint, unit tests, web build and Android bundle, then a local Supabase in Docker for the database tests, integration tests and all six browser tests (AI tests use the local OpenAI stand-in, so no secrets are needed).
