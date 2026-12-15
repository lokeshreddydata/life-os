import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Search } from "lucide-react";
import { getJournalEntry, listJournal } from "@lifeos/database";
import { deleteJournalAction } from "@/actions/lifestyle";
import { requireProfile } from "@/lib/auth";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/health/range-tabs";
import { Stat, StatGrid } from "@/components/health/stat";
import { JournalForm } from "@/components/lifestyle/forms";
import { ConfirmDelete } from "@/components/lifestyle/confirm-delete";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Journal" };

const MOOD = ["", "Very low", "Low", "Okay", "Good", "Great"];
const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export default async function JournalPage({ searchParams }: PageProps<"/journal">) {
  const { supabase } = await requireProfile();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  const kind = sp.kind === "gratitude" || sp.kind === "journal" ? sp.kind : undefined;
  const editId = typeof sp.edit === "string" && /^[0-9a-f-]{36}$/i.test(sp.edit) ? sp.edit : null;
  const [j, editing] = await Promise.all([listJournal(supabase, { search: q, kind }), editId ? getJournalEntry(supabase, editId) : null]);
  const tab = (k?: string) => `/journal?${new URLSearchParams({ ...(q ? { q } : {}), ...(k ? { kind: k } : {}) })}`;

  return (
    <div className="space-y-5 lo-fade-in">
      <PageHeader title="Journal" subtitle="A private space for reflection and gratitude." />

      <StatGrid>
        <Stat label="Writing streak" value={`${j.streak} ${j.streak === 1 ? "day" : "days"}`} sub={j.streak ? "Keep it gentle; any length counts" : "Write today to start"} />
        <Stat label="Entries" value={String(j.totalEntries)} sub="Last 13 months" />
        <Stat label="Gratitude entries" value={String(j.gratitudeCount)} sub="Last 13 months" />
        <Stat label="Privacy" value="Private" sub="Only you can read these" />
      </StatGrid>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_1.1fr]">
        <Card>
          <CardHeader title={editing ? "Edit entry" : "New entry"} action={editing ? <Link href="/journal" className="text-[13px] text-text-muted hover:text-text">Cancel</Link> : undefined} />
          <JournalForm key={editing?.id ?? "new"} today={j.today} entry={editing ?? undefined} />
        </Card>

        <Card>
          <CardHeader icon={<BookOpen size={16} />} title="Entries" />
          <form action="/journal" className="mb-3 flex gap-2">
            {kind ? <input type="hidden" name="kind" value={kind} /> : null}
            <div className="relative flex-1">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-subtle" />
              <input name="q" defaultValue={q} placeholder="Search your entries" aria-label="Search entries" className="h-10 w-full rounded-xl border border-border bg-surface pl-9 pr-3 text-[14px]" />
            </div>
            <button className="rounded-xl border border-border px-3 text-[13px] hover:bg-surface-2">Search</button>
          </form>
          <div className="mb-3 flex gap-1.5">
            {[
              { k: undefined, l: "All" },
              { k: "journal", l: "Journal" },
              { k: "gratitude", l: "Gratitude" },
            ].map((t) => (
              <Link key={t.l} href={tab(t.k)} className={cn("rounded-full px-3 py-1 text-[12.5px]", kind === t.k ? "bg-accent text-accent-fg" : "bg-surface-2 text-text-muted hover:text-text")}>
                {t.l}
              </Link>
            ))}
          </div>
          {j.entries.length ? (
            <ul className="space-y-3">
              {j.entries.map((e) => (
                <li key={e.id} className="rounded-xl border border-border p-3.5">
                  <div className="mb-1 flex items-center gap-2">
                    <p className="flex-1 text-caption text-text-muted">
                      {day(e.entry_date)}
                      {e.mood ? ` · ${MOOD[e.mood]}` : ""}
                    </p>
                    {e.kind === "gratitude" ? <Badge tone="success">Gratitude</Badge> : null}
                    <Link href={`/journal?edit=${e.id}`} className="text-caption text-text-muted hover:text-text">Edit</Link>
                    <ConfirmDelete action={deleteJournalAction.bind(null, e.id)} label={`Delete entry from ${e.entry_date}`} />
                  </div>
                  {e.title ? <p className="text-[14.5px] font-semibold">{e.title}</p> : null}
                  {e.kind === "gratitude" ? (
                    <ul className="ml-4 list-disc text-[14px] text-text">
                      {e.body.split("\n").map((line, i) => <li key={i}>{line}</li>)}
                    </ul>
                  ) : (
                    <p className="line-clamp-6 whitespace-pre-wrap text-[14px] text-text">{e.body}</p>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title={q ? "No entries match your search" : "No entries yet"} body={q ? "Try another word." : "Your first entry can be a single sentence."} />
          )}
        </Card>
      </div>
    </div>
  );
}
