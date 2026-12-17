import { downloadRecordFile, getRecord } from "@lifeos/database";
import { apiProfile, PRIVATE_HEADERS, unauthorized } from "@/lib/api-auth";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Streams a health record's file through this server with the user's own
 * permissions, so no storage URL ever reaches the browser. Content type
 * comes from the checked type stored at upload, never from the file name.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/records/[id]/file">) {
  const auth = await apiProfile();
  if (!auth) return unauthorized();
  const { id } = await ctx.params;
  if (!UUID.test(id)) return new Response("Not found", { status: 404, headers: PRIVATE_HEADERS });
  const record = await getRecord(auth.supabase, id);
  if (!record) return new Response("Not found", { status: 404, headers: PRIVATE_HEADERS });
  const blob = await downloadRecordFile(auth.supabase, record);
  const download = new URL(request.url).searchParams.get("download") === "1";
  const type = record.mime_type === "text/plain" ? "text/plain; charset=utf-8" : record.mime_type;
  return new Response(blob.stream(), {
    headers: {
      ...PRIVATE_HEADERS,
      "Content-Type": type,
      "Content-Length": String(blob.size),
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(record.file_name)}`,
      // Images and text can't run anything; the CSP is a second lock. (A CSP on a PDF can stop the browser's viewer.)
      ...(record.mime_type === "application/pdf" ? {} : { "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'self'" }),
    },
  });
}
