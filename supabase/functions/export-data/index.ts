// LIFEOS export-data: returns every row the signed-in user owns as JSON.
// Runs with the user's own JWT, so RLS guarantees it can only read their data.
import { authenticate, corsHeaders, json } from "../_shared/http.ts";

const TABLES = [
  "profiles", "notification_preferences", "habits", "habit_logs", "health_metrics", "sleep_logs", "water_logs",
  "meal_logs", "workout_logs", "mood_logs", "discipline_trackers", "discipline_logs", "goals", "daily_tasks",
  "journals", "health_records", "medications", "reminders", "daily_summaries", "ai_insights",
  "ai_conversations", "ai_messages", "user_integrations",
] as const;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(req) });
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);
  const auth = await authenticate(req);
  if (!auth) return json(req, { error: "unauthorized" }, 401);

  const out: Record<string, unknown> = {
    exported_at: new Date().toISOString(),
    user: { id: auth.user.id, email: auth.user.email, created_at: auth.user.created_at },
    note: "Health record files are not embedded; download them from Health records. This export contains every database row you own.",
  };
  try {
    for (const table of TABLES) {
      const rows: unknown[] = [];
      for (let from = 0; ; from += 1000) {
        const page = await auth.asUser.select(table, "select=*&order=created_at", [from, from + 999]);
        rows.push(...page);
        if (page.length < 1000) break;
      }
      out[table] = rows;
    }
  } catch (e) {
    console.error(e);
    return json(req, { error: "export_failed" }, 500);
  }
  return json(req, out, 200, {
    "Content-Disposition": `attachment; filename="lifeos-export-${new Date().toISOString().slice(0, 10)}.json"`,
  });
});
