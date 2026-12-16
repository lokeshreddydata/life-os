import { isISODate } from "@lifeos/business-logic";
import { getPeriodReport } from "@lifeos/database";
import { apiProfile, PRIVATE_HEADERS, unauthorized } from "@/lib/api-auth";
import { renderReportPdf } from "@/lib/report-pdf";

/** A weekly or monthly report as a PDF file. */
export async function GET(request: Request) {
  const auth = await apiProfile();
  if (!auth) return unauthorized();
  const sp = new URL(request.url).searchParams;
  const period = sp.get("period") === "month" ? "month" : "week";
  const date = sp.get("date");
  const report = await getPeriodReport(auth.supabase, period, date && isISODate(date) ? date : undefined);
  const pdf = await renderReportPdf(report);
  return new Response(new Uint8Array(pdf), {
    headers: {
      ...PRIVATE_HEADERS,
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="lifeos-${period}ly-report-${report.from}.pdf"`,
    },
  });
}
