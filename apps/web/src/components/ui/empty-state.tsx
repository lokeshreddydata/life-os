import type { ReactNode } from "react";

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border px-4 py-8 text-center">
      {icon ? <div className="mb-3 text-text-subtle">{icon}</div> : null}
      <p className="text-sm font-medium">{title}</p>
      {body ? <p className="mt-1 max-w-xs text-[13px] text-text-muted">{body}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
