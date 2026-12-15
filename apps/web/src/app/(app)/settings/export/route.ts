import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Downloads all of the user's data as JSON (via the export-data Edge Function, RLS-scoped). */
export async function GET() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { data, error } = await supabase.functions.invoke("export-data", { method: "POST" });
  if (error) return NextResponse.json({ error: "export_failed" }, { status: 502 });
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="lifeos-export-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
