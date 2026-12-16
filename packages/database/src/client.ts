import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@lifeos/types";

/** A Supabase client typed with the LIFEOS schema. Web and mobile create their own. */
export type LifeosClient = SupabaseClient<Database>;

export class DataError extends Error {
  constructor(
    message: string,
    public readonly code?: string,
  ) {
    super(message);
    this.name = "DataError";
  }
}

const FRIENDLY: Record<string, string> = {
  "23505": "That already exists.",
  "23514": "One of the values is outside the allowed range.",
  "23503": "That item no longer exists.",
  "42501": "You don't have permission to do that.",
  "22023": "One of the values is not valid.",
};

type Result<T> = { data: T; error: { message: string; code?: string } | null };

function raise(error: { message: string; code?: string }): never {
  const friendly = error.code ? FRIENDLY[error.code] : undefined;
  throw new DataError(friendly ?? error.message, error.code);
}

/** Throws a friendly DataError when a Supabase call failed; otherwise returns the (non-null) data. */
export function check<T>(result: Result<T>): NonNullable<T> {
  if (result.error) raise(result.error);
  return (result.data ?? []) as NonNullable<T>;
}

/** Like check(), for maybeSingle() queries where "no row" is a valid answer. */
export function checkMaybe<T>(result: Result<T>): T {
  if (result.error) raise(result.error);
  return result.data;
}

export async function requireUserId(client: LifeosClient): Promise<string> {
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) throw new DataError("You need to sign in again.", "401");
  return data.user.id;
}

/**
 * Fetches every row of a query in pages. PostgREST caps a response at
 * `max_rows` (1000 in config.jsonc), which would silently cut long date
 * ranges short. The query must have a stable order (end with .order("id")).
 */
export async function selectAll<T>(page: (from: number, to: number) => PromiseLike<Result<T[] | null>>, size = 1000): Promise<T[]> {
  const out: T[] = [];
  for (let start = 0; ; start += size) {
    const rows = check(await page(start, start + size - 1)) as T[];
    out.push(...rows);
    if (rows.length < size) return out;
    if (out.length >= 200_000) throw new DataError("That range has too much data for one request. Try a shorter range.");
  }
}
