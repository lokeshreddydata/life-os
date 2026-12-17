"use server";
import { revalidatePath } from "next/cache";
import { askAssistant, DataError, deleteConversation, getBriefing } from "@lifeos/database";
import { requireProfile } from "@/lib/auth";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type AskState = { error?: string | null; conversationId?: string | null; at?: number };

export async function askAction(conversationId: string | null, _: AskState, form: FormData): Promise<AskState> {
  const message = String(form.get("message") ?? "").trim();
  if (!message) return { error: "Type a question first.", conversationId };
  if (message.length > 2000) return { error: "Questions can be up to 2,000 characters.", conversationId };
  if (conversationId && !UUID.test(conversationId)) return { error: "That conversation no longer exists." };
  const { supabase } = await requireProfile();
  try {
    const a = await askAssistant(supabase, message, conversationId);
    revalidatePath("/ai");
    return { conversationId: a.conversationId, at: Date.now() };
  } catch (e) {
    revalidatePath("/ai");
    return { error: e instanceof DataError ? e.message : "LIFEOS Intelligence is unavailable right now.", conversationId, at: Date.now() };
  }
}

export async function briefingAction(kind: "daily" | "weekly", refresh: boolean): Promise<{ error?: string }> {
  const { supabase } = await requireProfile();
  try {
    await getBriefing(supabase, kind, refresh);
  } catch (e) {
    return { error: e instanceof DataError ? e.message : "The briefing couldn't be made right now." };
  }
  revalidatePath("/ai");
  revalidatePath("/dashboard");
  return {};
}

export async function deleteConversationAction(id: string): Promise<{ error?: string }> {
  if (!UUID.test(id)) return { error: "That conversation no longer exists." };
  const { supabase } = await requireProfile();
  try {
    await deleteConversation(supabase, id);
  } catch {
    return { error: "Could not delete. Please try again." };
  }
  revalidatePath("/ai");
  return {};
}
