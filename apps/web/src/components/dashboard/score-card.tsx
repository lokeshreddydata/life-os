import type { DailyScore } from "@lifeos/business-logic";
import { Info } from "lucide-react";
import { Card } from "@/components/ui/card";
import { ProgressRing } from "@/components/ui/progress-ring";

const CATEGORY_COLOR: Record<string, string> = {
  habits: "var(--color-habits)",
  activity: "var(--color-activity)",
  sleep: "var(--color-sleep)",
  nutrition: "var(--color-nutrition)",
  mental: "var(--color-mental)",
  personal: "var(--color-personal)",
};

export function ScoreCard({ score }: { score: DailyScore }) {
  return (
    <Card className="flex flex-col">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-[15px] font-semibold tracking-tight">LIFEOS score</h2>
        <span className="text-caption text-text-subtle">Today</span>
      </div>
      <div className="flex items-center gap-5">
        <ProgressRing value={score.score} size={128} stroke={11} gradient label="Daily LIFEOS score">
          {score.score === null ? (
            <span className="px-4 text-center text-caption text-text-muted">Not enough data yet</span>
          ) : (
            <>
              <span className="text-[34px] font-semibold leading-none tracking-tight tabular-nums">{score.score}</span>
              <span className="mt-1 text-caption text-text-subtle">of 100</span>
            </>
          )}
        </ProgressRing>
        <ul className="flex-1 space-y-2">
          {score.categories.map((c) => (
            <li key={c.key} className="text-[12.5px]">
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className={c.eligible ? "text-text" : "text-text-subtle"}>{c.label}</span>
                <span className="tabular-nums text-text-muted">{c.eligible ? `${c.points}/${c.weight}` : "—"}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
                <div
                  className="h-full rounded-full transition-[width] duration-500"
                  style={{ width: `${(c.ratio ?? 0) * 100}%`, background: CATEGORY_COLOR[c.key] }}
                />
              </div>
            </li>
          ))}
        </ul>
      </div>
      <details className="group mt-4 rounded-xl bg-surface-2/60 px-3.5 py-2.5 text-[12.5px]">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 text-text-muted hover:text-text">
          <Info size={14} /> How this score is calculated
        </summary>
        <div className="mt-2 space-y-1.5 text-text-muted">
          <p>
            Only categories with a target and data today are scored. Missing data is never counted as zero.
            {score.score !== null ? ` Today: ${score.earned} of ${score.available} available points.` : ""}
          </p>
          <ul className="space-y-1">
            {score.categories.map((c) => (
              <li key={c.key}>
                <span className="font-medium text-text">{c.label}</span> ({c.weight} pts): {c.explanation}
              </li>
            ))}
          </ul>
        </div>
      </details>
    </Card>
  );
}
