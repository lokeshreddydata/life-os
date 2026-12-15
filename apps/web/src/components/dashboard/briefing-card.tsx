import type { Briefing } from "@lifeos/business-logic";
import { Sparkles } from "lucide-react";

export function BriefingCard({ briefing, dateLabel }: { briefing: Briefing; dateLabel: string }) {
  return (
    <section className="lo-card relative overflow-hidden p-6">
      <div className="lo-glow pointer-events-none absolute inset-0" />
      <div className="relative">
        <p className="text-caption font-medium uppercase tracking-[0.16em] text-text-subtle">{dateLabel}</p>
        <h1 className="mt-2 text-[30px] font-semibold leading-tight tracking-tight sm:text-[36px]">
          <span className="lo-gradient-text">{briefing.headline}</span>
        </h1>
        <p className="mt-1 text-sm text-text-muted">{briefing.subline}</p>
        {briefing.priorities.length ? (
          <div className="mt-5">
            <p className="mb-2 flex items-center gap-1.5 text-[12.5px] font-medium text-text-muted">
              <Sparkles size={14} className="text-accent" /> Today&apos;s priorities
            </p>
            <ul className="space-y-1.5">
              {briefing.priorities.map((p) => (
                <li key={p} className="flex items-start gap-2.5 text-[14px]">
                  <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                  {p}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  );
}
