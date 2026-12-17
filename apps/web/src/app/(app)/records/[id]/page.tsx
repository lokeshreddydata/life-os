import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Download } from "lucide-react";
import { localDate } from "@lifeos/business-logic";
import { getRecord } from "@lifeos/database";
import { RECORD_CATEGORY_LABELS } from "@lifeos/validation";
import { deleteRecordAction } from "@/actions/records";
import { requireProfile } from "@/lib/auth";
import { Card, CardHeader } from "@/components/ui/card";
import { RecordForm } from "@/components/records/record-form";
import { ConfirmDelete } from "@/components/lifestyle/confirm-delete";

export const metadata: Metadata = { title: "Health record" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fmtBytes = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export default async function RecordPage({ params }: PageProps<"/records/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase, profile } = await requireProfile();
  const record = await getRecord(supabase, id);
  if (!record) notFound();
  const src = `/api/records/${record.id}/file`;
  const isImage = record.mime_type.startsWith("image/") && record.mime_type !== "image/heic";

  return (
    <div className="space-y-5 lo-fade-in">
      <Link href="/records" className="inline-flex items-center gap-1 text-[13px] text-text-muted hover:text-text">
        <ChevronLeft size={15} /> Health records
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-headline font-semibold tracking-tight">{record.title}</h1>
          <p className="text-[14px] text-text-muted">
            {RECORD_CATEGORY_LABELS[record.category as keyof typeof RECORD_CATEGORY_LABELS] ?? record.category} · {record.file_name} · {fmtBytes(Number(record.size_bytes))}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a href={`${src}?download=1`} className="inline-flex h-9 items-center gap-2 rounded-xl border border-border bg-surface px-3 text-[13px] font-medium hover:bg-surface-2">
            <Download size={15} /> Download
          </a>
          <ConfirmDelete action={deleteRecordAction.bind(null, record.id)} label={`Delete ${record.title}`} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.6fr_1fr]">
        <Card className="min-h-[420px] p-2">
          {isImage ? (
            // eslint-disable-next-line @next/next/no-img-element -- private file streamed per request; no image optimisation
            <img src={src} alt={record.title} className="mx-auto max-h-[75vh] rounded-xl object-contain" />
          ) : record.mime_type === "image/heic" ? (
            <div className="flex h-[400px] flex-col items-center justify-center gap-2 text-center text-[14px] text-text-muted">
              Most browsers can&apos;t show HEIC photos. Download the file to view it.
            </div>
          ) : (
            <iframe src={src} title={`Preview of ${record.title}`} className="h-[75vh] w-full rounded-xl bg-white" />
          )}
        </Card>
        <Card>
          <CardHeader title="Details" />
          <RecordForm today={localDate(profile.timezone)} record={record} />
        </Card>
      </div>
    </div>
  );
}
