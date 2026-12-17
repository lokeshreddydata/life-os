import { MAX_RECORD_BYTES, safeFileName, sniffRecordMime, type RecordInput, type RecordMimeType } from "@lifeos/validation";
import type { Database } from "@lifeos/types";
import { check, checkMaybe, DataError, requireUserId, type LifeosClient } from "./client";

/**
 * Health records: files in the private `health-records` bucket plus a row in
 * `health_records`. Files live under "<user id>/" and storage policies only
 * let the owner read them. Nothing here creates a public URL: web streams
 * files through its own server, mobile gets a signed URL valid for 60 seconds.
 */

export type HealthRecord = Database["public"]["Tables"]["health_records"]["Row"];
export const RECORDS_BUCKET = "health-records";
export const SIGNED_URL_SECONDS = 60;

export interface RecordFile {
  bytes: Uint8Array;
  name: string;
}

/** Checks size and content; returns the real type of the file. */
export function checkRecordFile(file: RecordFile): RecordMimeType {
  if (!file.bytes.length) throw new DataError("That file is empty.");
  if (file.bytes.length > MAX_RECORD_BYTES) throw new DataError("Files can be up to 25 MB.");
  const mime = sniffRecordMime(file.bytes.subarray(0, 4096));
  if (!mime) throw new DataError("Upload a PDF, JPEG, PNG, WebP, HEIC or plain-text file.");
  return mime;
}

export async function uploadRecord(client: LifeosClient, file: RecordFile, input: RecordInput): Promise<HealthRecord> {
  const userId = await requireUserId(client);
  const mime = checkRecordFile(file);
  const path = `${userId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
  const up = await client.storage.from(RECORDS_BUCKET).upload(path, file.bytes, { contentType: mime, upsert: false });
  if (up.error) throw new DataError(`Upload failed: ${up.error.message}`);
  const res = await client
    .from("health_records")
    .insert({
      user_id: userId,
      title: input.title,
      category: input.category,
      record_date: input.recordDate ?? null,
      storage_path: path,
      file_name: file.name.slice(0, 255) || "file",
      mime_type: mime,
      size_bytes: file.bytes.length,
      tags: input.tags ?? [],
      notes: input.notes || null,
    })
    .select()
    .single();
  if (res.error) {
    // Don't leave an orphaned file behind.
    await client.storage.from(RECORDS_BUCKET).remove([path]);
  }
  return check(res);
}

export async function updateRecord(client: LifeosClient, id: string, input: RecordInput): Promise<void> {
  check(
    await client
      .from("health_records")
      .update({ title: input.title, category: input.category, record_date: input.recordDate ?? null, tags: input.tags ?? [], notes: input.notes || null })
      .eq("id", id),
  );
}

/** Deletes the row, then the file. */
export async function deleteRecord(client: LifeosClient, id: string): Promise<void> {
  const row = checkMaybe(await client.from("health_records").select("storage_path").eq("id", id).maybeSingle());
  if (!row) return;
  check(await client.from("health_records").delete().eq("id", id));
  const rm = await client.storage.from(RECORDS_BUCKET).remove([row.storage_path]);
  if (rm.error) throw new DataError("The record was removed, but its file could not be deleted. Try again later.");
}

export async function getRecord(client: LifeosClient, id: string): Promise<HealthRecord | null> {
  return checkMaybe(await client.from("health_records").select("*").eq("id", id).maybeSingle());
}

/** Escapes characters that PostgREST filters and LIKE treat specially. */
function likeTerm(q: string): string {
  return q.replace(/[\\%_]/g, (c) => `\\${c}`).replace(/[,()"]/g, " ").trim();
}

export async function listRecords(
  client: LifeosClient,
  opts: { search?: string; category?: string; limit?: number } = {},
): Promise<{ records: HealthRecord[]; totalBytes: number }> {
  let q = client.from("health_records").select("*").order("record_date", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false });
  if (opts.category) q = q.eq("category", opts.category);
  const term = likeTerm(opts.search ?? "").slice(0, 100);
  if (term) {
    const tag = term.toLowerCase();
    q = q.or(`title.ilike.%${term}%,notes.ilike.%${term}%,file_name.ilike.%${term}%,tags.cs.{"${tag}"}`);
  }
  const records = check(await q.limit(opts.limit ?? 200));
  return { records, totalBytes: records.reduce((a, r) => a + Number(r.size_bytes), 0) };
}

/** The file's bytes, read with the user's own permissions. */
export async function downloadRecordFile(client: LifeosClient, record: HealthRecord): Promise<Blob> {
  const { data, error } = await client.storage.from(RECORDS_BUCKET).download(record.storage_path);
  if (error || !data) throw new DataError("Couldn't open that file.");
  return data;
}

/** A short-lived link for the mobile app to open the file. */
export async function recordSignedUrl(client: LifeosClient, record: HealthRecord): Promise<string> {
  const { data, error } = await client.storage.from(RECORDS_BUCKET).createSignedUrl(record.storage_path, SIGNED_URL_SECONDS);
  if (error || !data) throw new DataError("Couldn't open that file.");
  return data.signedUrl;
}
