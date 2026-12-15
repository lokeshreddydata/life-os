"use client";
import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import type { ActionState } from "@/actions/types";

/** Two-step delete (no browser dialogs). `action` is a bound server action. */
export function ConfirmDelete({ action, label, text = "Delete" }: { action: () => Promise<ActionState>; label: string; text?: string }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!confirming)
    return (
      <button type="button" onClick={() => setConfirming(true)} aria-label={label} className="rounded-lg p-1.5 text-text-subtle hover:bg-surface-2 hover:text-danger">
        <Trash2 size={15} />
      </button>
    );
  return (
    <span className="inline-flex items-center gap-1.5">
      {error ? <span className="text-caption text-danger">{error}</span> : null}
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await action();
            if (r.error) setError(r.error);
            else setConfirming(false);
          })
        }
        className="rounded-lg bg-danger/10 px-2.5 py-1 text-[12px] font-medium text-danger hover:bg-danger/15"
      >
        {pending ? "Deleting…" : text}
      </button>
      <button type="button" onClick={() => setConfirming(false)} className="rounded-lg px-2 py-1 text-[12px] text-text-muted hover:text-text">
        Keep
      </button>
    </span>
  );
}
