/** Public (browser-safe) configuration. Secrets never go in NEXT_PUBLIC_ variables. */
export function publicEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in apps/web/.env.local (see .env.example).",
    );
  }
  return { supabaseUrl: url, supabaseKey: key, siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000" };
}
