/**
 * Content Security Policy. Scripts need this request's nonce (Next.js adds
 * it to its own scripts during server rendering); everything else may only
 * come from this site, plus the Supabase API for the browser auth client.
 * Inline style attributes are allowed because charts and progress rings set
 * sizes and colours with them; style attributes cannot run code.
 */
// HTTPS is enforced by Strict-Transport-Security in production (next.config.ts).
export function contentSecurityPolicy(nonce: string, supabaseUrl: string, dev = process.env.NODE_ENV === "development"): string {
  let supabase = "";
  try {
    const u = new URL(supabaseUrl);
    supabase = `${u.origin} ${u.protocol === "https:" ? "wss:" : "ws:"}//${u.host}`;
  } catch {
    // no Supabase URL configured; the app shows a setup error anyway
  }
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    `connect-src 'self' ${supabase}`.trim(),
    "frame-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}
