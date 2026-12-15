// LIFEOS delete-account: permanently deletes the caller's account.
// 1. Verifies the JWT. 2. Requires an explicit confirmation phrase.
// 3. Removes their private storage files. 4. Deletes the auth user, which
//    cascades to every table (all user_id FKs are ON DELETE CASCADE).
import { admin, authenticate, corsHeaders, json } from "../_shared/http.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(req) });
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);
  const auth = await authenticate(req);
  if (!auth) return json(req, { error: "unauthorized" }, 401);

  let body: { confirm?: string } = {};
  try {
    body = await req.json();
  } catch {
    // handled by the confirmation check
  }
  if (body.confirm !== "DELETE") return json(req, { error: "confirmation_required", message: 'Send {"confirm":"DELETE"}.' }, 400);

  const svc = admin();
  const userId = auth.user.id;

  // Remove every file in the user's private folder.
  for (let i = 0; i < 100; i++) {
    const list = await svc.fetch("/storage/v1/object/list/health-records", {
      method: "POST",
      body: JSON.stringify({ prefix: `${userId}/`, limit: 100, offset: 0 }),
    });
    if (!list.ok) return json(req, { error: "storage_cleanup_failed" }, 500);
    const files = (await list.json()) as { name: string; id: string | null }[];
    const paths = files.filter((f) => f.id).map((f) => `${userId}/${f.name}`);
    if (!paths.length) break;
    const rm = await svc.fetch("/storage/v1/object/health-records", { method: "DELETE", body: JSON.stringify({ prefixes: paths }) });
    if (!rm.ok) return json(req, { error: "storage_cleanup_failed" }, 500);
  }

  const del = await svc.fetch(`/auth/v1/admin/users/${userId}`, { method: "DELETE" });
  if (!del.ok) return json(req, { error: "delete_failed" }, 500);
  return json(req, { deleted: true });
});
