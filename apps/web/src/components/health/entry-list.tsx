"use client";
import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { deleteEntryAction } from "@/actions/health";
import { FormError } from "@/components/ui/field";

export interface EntryRow {
  id: string;
  date: string;
  primary: string;
  secondary?: string | null;
}

/** A list of the user's own entries with a two-step delete (no browser dialogs). */
export function EntryList({
  kind,
  rows,
  empty,
}: {
  kind: "sleep" | "water" | "weight" | "mood" | "metric" | "workout";
  rows: EntryRow[];
  empty: string;
}) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!rows.length) return <p className="py-4 text-center text-[13px] text-text-subtle">{empty}</p>;
  return (
    <div>
      {error ? <FormError message={error} /> : null}
      <ul className="divide-y divide-border">
        {rows.map((r) => (
          <li key={r.id} className="flex items-center gap-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-medium">{r.primary}</p>
              <p className="truncate text-caption text-text-muted">
                {new Date(`${r.date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" })}
                {r.secondary ? ` · ${r.secondary}` : ""}
              </p>
            </div>
            {confirming === r.id ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const res = await deleteEntryAction(kind, r.id, r.date);
                      setError(res.error ?? null);
                      setConfirming(null);
                    })
                  }
                  className="rounded-lg bg-danger/10 px-2.5 py-1 text-[12px] font-medium text-danger hover:bg-danger/15"
                >
                  {pending ? "Deleting…" : "Delete"}
                </button>
                <button type="button" onClick={() => setConfirming(null)} className="rounded-lg px-2 py-1 text-[12px] text-text-muted hover:text-text">
                  Keep
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirming(r.id)}
                aria-label={`Delete entry from ${r.date}`}
                className="rounded-lg p-1.5 text-text-subtle hover:bg-surface-2 hover:text-danger"
              >
                <Trash2 size={15} />
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
