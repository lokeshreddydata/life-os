"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DataError, updateProfile } from "@lifeos/database";
import { fieldErrors, profileUpdateSchema } from "@lifeos/validation";
import { requireProfile } from "@/lib/auth";
import type { ActionState } from "./types";

export async function updateProfileAction(input: unknown): Promise<ActionState> {
  const parsed = profileUpdateSchema.safeParse(input);
  if (!parsed.success) return { error: "Please check the highlighted fields.", fieldErrors: fieldErrors(parsed.error) };
  const { supabase } = await requireProfile();
  try {
    await updateProfile(supabase, parsed.data);
  } catch (e) {
    return { error: e instanceof DataError ? e.message : "Could not save settings." };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Saved." };
}

export async function deleteAccountAction(confirm: string): Promise<ActionState> {
  if (confirm !== "DELETE") return { error: "Type DELETE to confirm." };
  const { supabase } = await requireProfile({ allowIncompleteOnboarding: true });
  const { error } = await supabase.functions.invoke("delete-account", { body: { confirm: "DELETE" } });
  if (error) return { error: "Account deletion failed. Nothing was deleted from your sign-in; please try again." };
  await supabase.auth.signOut();
  redirect("/login?deleted=1");
}
