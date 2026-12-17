"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { localDate } from "@lifeos/business-logic";
import { DataError, deleteRecord, updateRecord, uploadRecord } from "@lifeos/database";
import { fieldErrors, MAX_RECORD_BYTES, parseTags, recordSchema } from "@lifeos/validation";
import { requireProfile } from "@/lib/auth";
import type { ActionState } from "./types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const str = (v: FormDataEntryValue | null) => (v === null ? "" : String(v).trim());

function parseMeta(form: FormData, today: string) {
  const recordDate = str(form.get("recordDate")) || null;
  if (recordDate && recordDate > today) return { error: { recordDate: "The date can't be in the future." } } as const;
  const parsed = recordSchema.safeParse({
    title: str(form.get("title")),
    category: form.get("category"),
    recordDate,
    tags: parseTags(str(form.get("tags"))),
    notes: str(form.get("notes")) || null,
  });
  return parsed.success ? ({ data: parsed.data } as const) : ({ error: fieldErrors(parsed.error) } as const);
}

export async function uploadRecordAction(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, profile } = await requireProfile();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { fieldErrors: { file: "Choose a file to upload." } };
  if (file.size > MAX_RECORD_BYTES) return { fieldErrors: { file: "Files can be up to 25 MB." } };
  const meta = parseMeta(form, localDate(profile.timezone));
  if (meta.error) return { fieldErrors: meta.error };
  try {
    await uploadRecord(supabase, { bytes: new Uint8Array(await file.arrayBuffer()), name: file.name }, meta.data);
  } catch (e) {
    return e instanceof DataError ? { fieldErrors: { file: e.message } } : { error: "Upload failed. Please try again." };
  }
  revalidatePath("/records");
  return { ok: true };
}

export async function updateRecordAction(id: string, _: ActionState, form: FormData): Promise<ActionState> {
  if (!UUID.test(id)) return { error: "That record no longer exists." };
  const { supabase, profile } = await requireProfile();
  const meta = parseMeta(form, localDate(profile.timezone));
  if (meta.error) return { fieldErrors: meta.error };
  try {
    await updateRecord(supabase, id, meta.data);
  } catch (e) {
    return { error: e instanceof DataError ? e.message : "Could not save. Please try again." };
  }
  revalidatePath("/records");
  revalidatePath(`/records/${id}`);
  return { ok: true };
}

export async function deleteRecordAction(id: string): Promise<ActionState> {
  if (!UUID.test(id)) return { error: "That record no longer exists." };
  const { supabase } = await requireProfile();
  try {
    await deleteRecord(supabase, id);
  } catch (e) {
    return { error: e instanceof DataError ? e.message : "Could not delete. Please try again." };
  }
  revalidatePath("/records");
  redirect("/records");
}
