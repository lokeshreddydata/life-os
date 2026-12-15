# LIFEOS database

Postgres on Supabase. Migrations live in `supabase/migrations/` and apply in order:

| Migration | Contents |
| --- | --- |
| `…0100_foundation_profiles` | `set_updated_at()`, timezone/score-weight validation, `profiles`, `notification_preferences`, sign-up trigger `handle_new_user` |
| `…0200_goals_habits` | `goals`, `daily_tasks`, `habits`, `habit_logs` |
| `…0300_health_tracking` | `health_metrics`, `sleep_logs`, `water_logs`, `meal_logs`, `workout_logs`, `mood_logs`, `discipline_trackers`, `discipline_logs` |
| `…0400_records_ai_system` | `journals`, `health_records`, `medications`, `reminders`, `daily_summaries`, `ai_insights`, `ai_conversations`, `ai_messages`, `user_integrations` |
| `…0500_rls_policies` | RLS on every table, owner policies, anon revoked |
| `…0600_storage` | private `health-records` bucket + per-user folder policies |

## Conventions

- UUID primary keys (`gen_random_uuid()`), `created_at` / `updated_at` (trigger) on every table.
- `user_id → auth.users(id) ON DELETE CASCADE` everywhere: deleting the account deletes all data.
- Child rows use composite FKs `(parent_id, user_id)` so ownership can't be mixed.
- `log_date` is the user's local date. Sleep uses `sleep_date` (the morning you woke).
- Input validation via CHECK constraints (ranges, enums as text checks, lengths) plus a trigger for timezone and score weights.

## Notable constraints

| Table | Rule |
| --- | --- |
| `habit_logs` | `UNIQUE (habit_id, log_date)`; status ∈ completed / partial / skipped / not_applicable |
| `habits` | one active habit per name per user (case-insensitive partial unique index); frequency-specific checks |
| `health_metrics` | append-only (no UPDATE privilege); per-metric plausibility ranges; blood pressure needs both values; `(user_id, source, external_id)` unique for Health Connect dedupe |
| `sleep_logs` | `duration_minutes` generated from timestamps; wake > bedtime; ≤ 20 h |
| `mood_logs` | one per user per day, 1–5 scales |
| `health_records` | storage path must start with the owner's id; allowed MIME types; ≤ 25 MB |
| `ai_messages`, `ai_insights` | clients can read/delete only; writes come from Edge Functions |
| `user_integrations` | `connected` requires `consent_granted_at` |

## Row Level Security

Every public table has RLS enabled. Standard policies: `select/insert/update/delete … to authenticated using (user_id = auth.uid())`. `profiles` and `notification_preferences` allow select/update of your own row only (created by trigger). The `anon` role has no table privileges.

Storage: `health-records` bucket is private; policies only allow objects whose first path segment is `auth.uid()`. Files are served through short-lived signed URLs.

## Workflow

```bash
supabase migration new <name>     # create a migration
pnpm db:reset                     # re-apply everything locally
pnpm db:test                      # pgTAP tests in supabase/tests/database
pnpm db:types                     # regenerate packages/types/src/database.generated.ts
supabase db push                  # apply to the linked hosted project
```
