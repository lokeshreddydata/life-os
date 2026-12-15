"use server";
import { redirect } from "next/navigation";
import { localDate } from "@lifeos/business-logic";
import { completeOnboarding, DataError } from "@lifeos/database";
import { fieldErrors, onboardingSchema } from "@lifeos/validation";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "./types";

export async function submitOnboarding(input: unknown): Promise<ActionState> {
  const parsed = onboardingSchema.safeParse(input);
  if (!parsed.success) return { error: "Please check the highlighted fields.", fieldErrors: fieldErrors(parsed.error) };
  const supabase = await createClient();
  try {
    await completeOnboarding(supabase, parsed.data, localDate(parsed.data.timezone));
  } catch (e) {
    return { error: e instanceof DataError ? e.message : "Something went wrong saving your answers. Please try again." };
  }
  redirect("/dashboard");
}
