import "server-only";
import { revalidatePath } from "next/cache";
import { localDate } from "@lifeos/business-logic";
import { DataError, getDashboardData, refreshPastSummary, saveDailySummary } from "@lifeos/database";
import { requireProfile } from "@/lib/auth";
import type { ActionState } from "./types";

export type MutationContext = Awaited<ReturnType<typeof requireProfile>> & { today: string };

const PATHS = ["/dashboard", "/habits", "/health", "/health/sleep", "/health/hydration", "/health/weight", "/health/activity", "/health/vitals", "/health/body", "/mind", "/nutrition", "/discipline", "/goals", "/journal"];

/**
 * Runs a mutation as the signed-in user, then refreshes the daily summary for
 * today (and for a backdated day, when the entry was for one) and the pages
 * that show it.
 */
export async function mutate(
  fn: (ctx: MutationContext) => Promise<void>,
  options: { entryDate?: string } = {},
): Promise<ActionState> {
  const ctx = await requireProfile();
  const today = localDate(ctx.profile.timezone);
  try {
    await fn({ ...ctx, today });
  } catch (e) {
    return { error: e instanceof DataError ? e.message : "Could not save. Please try again." };
  }
  try {
    const data = await getDashboardData(ctx.supabase);
    if (data) await saveDailySummary(ctx.supabase, data);
    if (options.entryDate && options.entryDate !== today) {
      await refreshPastSummary(ctx.supabase, ctx.userId, options.entryDate);
    }
  } catch {
    // Summaries are a cache for analytics; never fail the user's action over them.
  }
  for (const p of PATHS) revalidatePath(p);
  return { ok: true };
}
