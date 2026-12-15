// Shared helpers for LIFEOS Edge Functions.
//
// Dependency-free on purpose: functions talk to Supabase Auth, PostgREST and
// Storage over plain fetch, which keeps cold starts fast and avoids pulling
// packages at boot.

const ALLOWED_ORIGINS = (Deno.env.get("LIFEOS_ALLOWED_ORIGINS") ?? "http://localhost:3000,http://127.0.0.1:3000")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

export function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("origin") ?? "";
  return {
    // Native apps send no Origin header; browsers must be on the allow-list.
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS.includes(origin) ? origin : (ALLOWED_ORIGINS[0] ?? ""),
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

export function json(req: Request, body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...corsHeaders(req), ...extra },
  });
}

function env(name: string): string {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

export interface AuthUser {
  id: string;
  email?: string;
  created_at?: string;
}

/** Minimal Supabase REST client acting with a given bearer token. */
export class Rest {
  constructor(
    private readonly token: string,
    private readonly apiKey: string,
  ) {}

  private get base() {
    return env("SUPABASE_URL");
  }

  private headers(extra: Record<string, string> = {}) {
    return { apikey: this.apiKey, Authorization: `Bearer ${this.token}`, "Content-Type": "application/json", ...extra };
  }

  /** GET /rest/v1/<table>?<query>. Returns rows, or throws. */
  async select<T = Record<string, unknown>>(table: string, query: string, range?: [number, number]): Promise<T[]> {
    const extra: Record<string, string> = range ? { Range: `${range[0]}-${range[1]}`, "Range-Unit": "items" } : {};
    const res = await fetch(`${this.base}/rest/v1/${table}?${query}`, { headers: this.headers(extra) });
    if (!res.ok) throw new Error(`select ${table} failed: ${res.status}`);
    return res.json();
  }

  /** Exact row count for a filter (HEAD + Prefer: count=exact). */
  async count(table: string, query: string): Promise<number> {
    const res = await fetch(`${this.base}/rest/v1/${table}?select=id&${query}`, {
      method: "HEAD",
      headers: this.headers({ Prefer: "count=exact" }),
    });
    if (!res.ok) throw new Error(`count ${table} failed: ${res.status}`);
    return Number(res.headers.get("content-range")?.split("/")[1] ?? 0);
  }

  async insert<T = Record<string, unknown>>(table: string, row: Record<string, unknown>): Promise<T> {
    const res = await fetch(`${this.base}/rest/v1/${table}`, {
      method: "POST",
      headers: this.headers({ Prefer: "return=representation" }),
      body: JSON.stringify(row),
    });
    if (!res.ok) throw new Error(`insert ${table} failed: ${res.status} ${await res.text()}`);
    return (await res.json())[0];
  }

  fetch(path: string, init: RequestInit = {}) {
    return fetch(`${this.base}${path}`, { ...init, headers: { ...this.headers(), ...(init.headers as Record<string, string>) } });
  }
}

/** Service-role REST client: bypasses RLS. Only ever used with the verified user's id. */
export function admin(): Rest {
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  return new Rest(key, key);
}

/** Verifies the caller's JWT with Supabase Auth; returns the user and a client that acts as them (RLS applies). */
export async function authenticate(req: Request): Promise<{ user: AuthUser; asUser: Rest } | null> {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const anon = env("SUPABASE_ANON_KEY");
  const res = await fetch(`${env("SUPABASE_URL")}/auth/v1/user`, { headers: { apikey: anon, Authorization: `Bearer ${token}` } });
  if (!res.ok) return null;
  const user = (await res.json()) as AuthUser;
  if (!user?.id) return null;
  return { user, asUser: new Rest(token, anon) };
}
