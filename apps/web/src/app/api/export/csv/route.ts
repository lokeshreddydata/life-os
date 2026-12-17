import { localDate, resolveAnalyticsRange, toCsv } from "@lifeos/business-logic";
import { getExportRows } from "@lifeos/database";
import { apiProfile, PRIVATE_HEADERS, unauthorized } from "@/lib/api-auth";

/** Daily metrics as CSV for a date range (max two years). Empty cells mean "not logged", never 0. */
export async function GET(request: Request) {
  const auth = await apiProfile();
  if (!auth) return unauthorized();
  const sp = new URL(request.url).searchParams;
  const { range, error } = resolveAnalyticsRange({ range: "custom", from: sp.get("from"), to: sp.get("to") }, localDate(auth.profile.timezone));
  if (error) return new Response(error, { status: 400, headers: PRIVATE_HEADERS });
  const { header, rows } = await getExportRows(auth.supabase, range.from, range.to);
  // The BOM lets Excel open the file as UTF-8.
  return new Response(`﻿${toCsv(header, rows)}`, {
    headers: {
      ...PRIVATE_HEADERS,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="lifeos-${range.from}-to-${range.to}.csv"`,
    },
  });
}
