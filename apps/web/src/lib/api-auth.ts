import "server-only";
import type { Profile } from "@lifeos/types";
import { createClient } from "@/lib/supabase/server";

/** For route handlers: the signed-in user's client and profile, or null (respond 401). */
export async function apiProfile() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return null;
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (!profile) return null;
  return { supabase, userId, profile: profile as Profile };
}

export const PRIVATE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
};

export function unauthorized() {
  return new Response("Sign in to continue.", { status: 401, headers: PRIVATE_HEADERS });
}
