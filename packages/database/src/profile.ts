import type { Profile, Update } from "@lifeos/types";
import type { OnboardingInput, ProfileUpdateInput } from "@lifeos/validation";
import { check, checkMaybe, requireUserId, type LifeosClient } from "./client";

export async function getProfile(client: LifeosClient): Promise<Profile | null> {
  const userId = await requireUserId(client);
  return checkMaybe(await client.from("profiles").select("*").eq("id", userId).maybeSingle());
}

/**
 * Saves onboarding answers: profile + targets, an optional first weight
 * measurement, and optional starter habits. Only name, units, timezone and
 * two targets are required; nothing sensitive is mandatory.
 */
export async function completeOnboarding(client: LifeosClient, input: OnboardingInput, today: string) {
  const userId = await requireUserId(client);
  check(
    await client
      .from("profiles")
      .update({
        display_name: input.displayName,
        date_of_birth: input.dateOfBirth ?? null,
        height_cm: input.heightCm ?? null,
        unit_system: input.unitSystem,
        timezone: input.timezone,
        sleep_target_minutes: input.sleepTargetMinutes,
        water_target_ml: input.waterTargetMl,
        step_target: input.stepTarget ?? null,
        exercise_target_minutes: input.exerciseTargetMinutes ?? null,
        fitness_goals: input.fitnessGoals,
        onboarding_completed_at: new Date().toISOString(),
      })
      .eq("id", userId),
  );

  if (input.weightKg) {
    check(
      await client.from("health_metrics").insert({
        user_id: userId,
        metric_type: "weight_kg",
        value: input.weightKg,
        unit: "kg",
        log_date: today,
        source: "manual",
      }),
    );
  }

  const names = [...new Set(input.starterHabits.map((n) => n.trim()).filter(Boolean))];
  if (names.length) {
    const { data: existing } = await client.from("habits").select("name").eq("is_archived", false);
    const taken = new Set((existing ?? []).map((h) => h.name.trim().toLowerCase()));
    const rows = names
      .filter((n) => !taken.has(n.toLowerCase()))
      .map((name, i) => ({
        user_id: userId,
        name,
        category: guessCategory(name),
        frequency: "daily" as const,
        start_date: today,
        sort_order: i,
      }));
    if (rows.length) check(await client.from("habits").insert(rows));
  }
}

function guessCategory(name: string) {
  const n = name.toLowerCase();
  if (/(walk|run|gym|workout|exercise|stretch|yoga|steps)/.test(n)) return "fitness" as const;
  if (/(meditat|journal|gratitude|breath)/.test(n)) return "mental_wellness" as const;
  if (/(read|learn|study|course)/.test(n)) return "learning" as const;
  if (/(plan|focus|inbox|deep work)/.test(n)) return "productivity" as const;
  if (/(no |quit|limit|avoid)/.test(n)) return "discipline" as const;
  return "health" as const;
}

export async function updateProfile(client: LifeosClient, input: ProfileUpdateInput) {
  const userId = await requireUserId(client);
  const patch: Record<string, unknown> = {};
  // Maps camelCase form fields to snake_case columns.
  const map: [keyof ProfileUpdateInput, string][] = [
    ["displayName", "display_name"],
    ["dateOfBirth", "date_of_birth"],
    ["heightCm", "height_cm"],
    ["unitSystem", "unit_system"],
    ["timezone", "timezone"],
    ["theme", "theme"],
    ["sleepTargetMinutes", "sleep_target_minutes"],
    ["waterTargetMl", "water_target_ml"],
    ["stepTarget", "step_target"],
    ["exerciseTargetMinutes", "exercise_target_minutes"],
    ["calorieTarget", "calorie_target"],
    ["proteinTargetG", "protein_target_g"],
    ["scoreWeights", "score_weights"],
    ["aiEnabled", "ai_enabled"],
    ["aiIncludeJournal", "ai_include_journal"],
  ];
  for (const [from, to] of map) if (input[from] !== undefined) patch[to] = input[from];
  if (Object.keys(patch).length === 0) return;
  check(await client.from("profiles").update(patch as Update<"profiles">).eq("id", userId));
}
