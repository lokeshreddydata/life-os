import "server-only";
import { redirect } from "next/navigation";
import type { Profile } from "@lifeos/types";
import { createClient } from "@/lib/supabase/server";

/** Data access layer: the signed-in user's id + profile, or a redirect. */
export async function requireProfile(opts: { allowIncompleteOnboarding?: boolean } = {}) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (!profile) redirect("/login");
  if (!profile.onboarding_completed_at && !opts.allowIncompleteOnboarding) redirect("/onboarding");
  return { supabase, userId, profile: profile as Profile, email: (data?.claims?.email as string | undefined) ?? null };
}
