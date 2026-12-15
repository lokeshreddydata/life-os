import Link from "next/link";
import { TREND_RANGES, type TrendRange } from "@lifeos/business-logic";
import { cn } from "@/lib/cn";

export function RangeTabs({ basePath, current, query }: { basePath: string; current: TrendRange; query?: string }) {
  return (
    <nav aria-label="Date range" className="inline-flex rounded-xl border border-border bg-surface p-1">
      {TREND_RANGES.map((r) => (
        <Link
          key={r}
          href={`${basePath}?${query ? `${query}&` : ""}range=${r}`}
          scroll={false}
          aria-current={r === current ? "page" : undefined}
          className={cn(
            "rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors",
            r === current ? "bg-accent text-accent-fg" : "text-text-muted hover:text-text",
          )}
        >
          {r} days
        </Link>
      ))}
    </nav>
  );
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-headline font-semibold tracking-tight">{title}</h1>
        <p className="text-[14px] text-text-muted">{subtitle}</p>
      </div>
      {children}
    </div>
  );
}
