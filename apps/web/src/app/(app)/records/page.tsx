import type { Metadata } from "next";
import Link from "next/link";
import { FileHeart, FileImage, FileText, Lock, Search } from "lucide-react";
import { localDate } from "@lifeos/business-logic";
import { listRecords } from "@lifeos/database";
import { RECORD_CATEGORIES, RECORD_CATEGORY_LABELS } from "@lifeos/validation";
import { requireProfile } from "@/lib/auth";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/health/range-tabs";
import { RecordForm } from "@/components/records/record-form";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Health records" };

const fmtBytes = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const fmtDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export default async function RecordsPage({ searchParams }: PageProps<"/records">) {
  const { supabase, profile } = await requireProfile();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  const category = typeof sp.category === "string" && (RECORD_CATEGORIES as readonly string[]).includes(sp.category) ? sp.category : undefined;
  const { records, totalBytes } = await listRecords(supabase, { search: q, category });
  const tab = (c?: string) => `/records?${new URLSearchParams({ ...(q ? { q } : {}), ...(c ? { category: c } : {}) })}`;

  return (
    <div className="space-y-5 lo-fade-in">
      <PageHeader title="Health records" subtitle="Lab results, reports, prescriptions and scans, stored privately for you." />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_1.3fr]">
        <Card>
          <CardHeader title="Upload a record" />
          <RecordForm today={localDate(profile.timezone)} />
          <p className="mt-4 flex items-start gap-2 text-caption text-text-subtle">
            <Lock size={13} className="mt-0.5 shrink-0" />
            Files are stored in a private space only your account can read. They are never public and are not sent to the AI assistant.
          </p>
        </Card>

        <Card>
          <CardHeader icon={<FileHeart size={16} />} title="Your records" subtitle={records.length ? `${records.length} shown · ${fmtBytes(totalBytes)}` : undefined} />
          <form action="/records" className="mb-3 flex gap-2">
            {category ? <input type="hidden" name="category" value={category} /> : null}
            <div className="relative flex-1">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-subtle" />
              <input name="q" defaultValue={q} placeholder="Search titles, notes, file names, tags" aria-label="Search records" className="h-10 w-full rounded-xl border border-border bg-surface pl-9 pr-3 text-[14px]" />
            </div>
            <button className="rounded-xl border border-border px-3 text-[13px] hover:bg-surface-2">Search</button>
          </form>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {[undefined, ...RECORD_CATEGORIES].map((c) => (
              <Link
                key={c ?? "all"}
                href={tab(c)}
                aria-current={c === category ? "page" : undefined}
                className={cn("rounded-full border px-3 py-1 text-[12.5px]", c === category ? "border-accent bg-accent/10 text-accent" : "border-border text-text-muted hover:text-text")}
              >
                {c ? RECORD_CATEGORY_LABELS[c] : "All"}
              </Link>
            ))}
          </div>
          {records.length === 0 ? (
            <EmptyState
              icon={<FileHeart size={26} />}
              title={q || category ? "No records match" : "No records yet"}
              body={q || category ? "Try another search or type." : "Upload a lab report or prescription to keep everything in one private place."}
            />
          ) : (
            <ul className="divide-y divide-border">
              {records.map((r) => (
                <li key={r.id}>
                  <Link href={`/records/${r.id}`} className="flex items-center gap-3 py-3 hover:opacity-80">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-text-muted">
                      {r.mime_type.startsWith("image/") ? <FileImage size={16} /> : <FileText size={16} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium">{r.title}</span>
                      <span className="block truncate text-caption text-text-muted">
                        {RECORD_CATEGORY_LABELS[r.category as keyof typeof RECORD_CATEGORY_LABELS] ?? r.category}
                        {r.record_date ? ` · ${fmtDate(r.record_date)}` : ""} · {fmtBytes(Number(r.size_bytes))}
                        {r.tags.length ? ` · ${r.tags.map((t) => `#${t}`).join(" ")}` : ""}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
