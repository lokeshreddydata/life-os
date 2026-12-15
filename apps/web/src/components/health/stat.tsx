import type { ReactNode } from "react";

/** A labelled summary number. `value` null renders an em dash with an explanation, never a 0. */
export function Stat({ label, value, sub }: { label: string; value: ReactNode | null; sub?: ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl bg-surface-2/60 px-3.5 py-3">
      <p className="text-caption text-text-muted">{label}</p>
      <p className="mt-0.5 truncate text-[20px] font-semibold tracking-tight">{value ?? <span className="text-text-subtle">—</span>}</p>
      {sub ? <p className="truncate text-caption text-text-subtle">{sub}</p> : null}
    </div>
  );
}

export function StatGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>;
}
