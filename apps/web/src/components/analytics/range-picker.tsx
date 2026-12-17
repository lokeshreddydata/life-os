import Link from "next/link";
import { ANALYTICS_RANGES, RANGE_LABELS, type AnalyticsRange } from "@lifeos/business-logic";
import { cn } from "@/lib/cn";

/** Preset ranges as links, plus a custom from/to form (a plain GET form). */
export function AnalyticsRangePicker({ range, today, basePath = "/analytics" }: { range: AnalyticsRange; today: string; basePath?: string }) {
  return (
    <div className="flex flex-col gap-2 lg:items-end">
      <nav aria-label="Date range" className="inline-flex flex-wrap rounded-xl border border-border bg-surface p-1">
        {ANALYTICS_RANGES.map((r) => (
          <Link
            key={r}
            href={`${basePath}?range=${r}`}
            scroll={false}
            aria-current={r === range.key ? "page" : undefined}
            className={cn(
              "rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors",
              r === range.key ? "bg-accent text-accent-fg" : "text-text-muted hover:text-text",
            )}
          >
            {RANGE_LABELS[r]}
          </Link>
        ))}
      </nav>
      <form action={basePath} className="flex flex-wrap items-center gap-2 text-[13px]">
        <input type="hidden" name="range" value="custom" />
        <label className="flex items-center gap-1.5 text-text-muted">
          From
          <input type="date" name="from" required max={today} defaultValue={range.key === "custom" ? range.from : undefined} className="h-9 rounded-lg border border-border bg-surface px-2 text-text" />
        </label>
        <label className="flex items-center gap-1.5 text-text-muted">
          To
          <input type="date" name="to" required max={today} defaultValue={range.key === "custom" ? range.to : undefined} className="h-9 rounded-lg border border-border bg-surface px-2 text-text" />
        </label>
        <button className={cn("h-9 rounded-lg border px-3 font-medium", range.key === "custom" ? "border-accent bg-accent text-accent-fg" : "border-border hover:bg-surface-2")}>
          Apply
        </button>
      </form>
    </div>
  );
}
