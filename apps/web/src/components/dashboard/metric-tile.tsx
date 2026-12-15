import type { ReactNode } from "react";

export function MetricTile({
  label,
  value,
  unit,
  sub,
  icon,
  color,
  progress,
}: {
  label: string;
  value: string | null;
  unit?: string;
  sub?: ReactNode;
  icon: ReactNode;
  color: string;
  /** 0-100 for a thin progress bar */
  progress?: number | null;
}) {
  return (
    <div className="lo-card flex flex-col justify-between p-4">
      <div className="flex items-center justify-between">
        <span className="text-[12.5px] font-medium text-text-muted">{label}</span>
        <span className="flex h-7 w-7 items-center justify-center rounded-lg" style={{ color, background: `color-mix(in srgb, ${color} 12%, transparent)` }}>
          {icon}
        </span>
      </div>
      <div className="mt-3">
        {value === null ? (
          <p className="text-[22px] font-semibold tracking-tight text-text-subtle">—</p>
        ) : (
          <p className="text-[24px] font-semibold tracking-tight tabular-nums">
            {value}
            {unit ? <span className="ml-1 text-sm font-medium text-text-muted">{unit}</span> : null}
          </p>
        )}
        <div className="mt-0.5 min-h-4 text-caption text-text-subtle">{sub ?? (value === null ? "No data yet" : null)}</div>
      </div>
      {progress !== undefined ? (
        <div className="mt-3 h-1 overflow-hidden rounded-full bg-surface-2">
          <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.min(100, progress ?? 0)}%`, background: color }} />
        </div>
      ) : null}
    </div>
  );
}
