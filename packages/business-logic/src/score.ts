import {
  DEFAULT_SCORE_WEIGHTS,
  SCORE_CATEGORIES,
  SCORE_CATEGORY_LABELS,
  type ScoreCategory,
  type ScoreWeights,
} from "@lifeos/types";

/**
 * LIFEOS daily score.
 *
 * Rules:
 * - Each category has a weight in points (default 30/20/20/15/10/5).
 * - A category is scored only when it is configured (has a target where one
 *   is needed) AND has data for the day. Missing data is "not scored", never
 *   zero.
 * - The final score is earned points / points available from eligible
 *   categories, scaled to 100. So a day with only habits and sleep logged is
 *   scored out of those two categories.
 */

export interface DailyScoreInput {
  weights?: Partial<ScoreWeights> | null;
  /**
   * `checkedIn` = habits with any log today. While a day is in progress and
   * nothing has been checked in, habits are not scored yet (pending ≠ failed).
   * For finished days pass checkedIn = countableDue.
   */
  habits: { countableDue: number; credit: number; checkedIn?: number } | null;
  activity: {
    steps: number | null;
    stepTarget: number | null;
    exerciseMinutes: number | null;
    exerciseTarget: number | null;
  };
  sleep: { minutes: number | null; targetMinutes: number | null; quality: number | null };
  nutrition: {
    waterMl: number | null;
    waterTargetMl: number | null;
    calories: number | null;
    calorieTarget: number | null;
    proteinG: number | null;
    proteinTargetG: number | null;
  };
  mental: { mood: number | null; stress: number | null; energy: number | null };
  personal: { due: number; done: number; checkedIn?: number };
}

export interface CategoryScore {
  key: ScoreCategory;
  label: string;
  weight: number;
  eligible: boolean;
  /** 0-1 when eligible */
  ratio: number | null;
  points: number | null;
  explanation: string;
}

export interface DailyScore {
  score: number | null;
  earned: number;
  available: number;
  categories: CategoryScore[];
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const pct = (r: number) => `${Math.round(r * 100)}%`;
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export function normalizeWeights(weights?: Partial<ScoreWeights> | null): ScoreWeights {
  const out = { ...DEFAULT_SCORE_WEIGHTS };
  if (weights) {
    for (const key of SCORE_CATEGORIES) {
      const v = weights[key];
      if (typeof v === "number" && Number.isFinite(v) && v >= 0) out[key] = v;
    }
  }
  return out;
}

/** Ratio for sleep duration: full credit from target to target + 2h. */
export function sleepDurationRatio(minutes: number, target: number): number {
  if (minutes < target) return clamp01(minutes / target);
  const excess = minutes - target;
  if (excess <= 120) return 1;
  return Math.max(0.5, 1 - (excess - 120) / 240);
}

function scoreCategory(key: ScoreCategory, input: DailyScoreInput): { ratio: number | null; explanation: string } {
  switch (key) {
    case "habits": {
      const h = input.habits;
      if (!h || h.countableDue <= 0) return { ratio: null, explanation: "No habits due today." };
      if (h.checkedIn === 0) return { ratio: null, explanation: "No habit check-ins yet today. Habits are scored once you start." };
      const r = clamp01(h.credit / h.countableDue);
      return {
        ratio: r,
        explanation: `${h.credit % 1 === 0 ? h.credit : h.credit.toFixed(1)} of ${h.countableDue} due habits done (partial = ½; skipped and N/A are not counted).`,
      };
    }
    case "activity": {
      const a = input.activity;
      const parts: number[] = [];
      const notes: string[] = [];
      if (a.steps !== null && a.stepTarget) {
        parts.push(clamp01(a.steps / a.stepTarget));
        notes.push(`steps ${pct(clamp01(a.steps / a.stepTarget))} of target`);
      }
      if (a.exerciseMinutes !== null && a.exerciseTarget) {
        parts.push(clamp01(a.exerciseMinutes / a.exerciseTarget));
        notes.push(`exercise ${pct(clamp01(a.exerciseMinutes / a.exerciseTarget))} of target`);
      }
      if (!parts.length) return { ratio: null, explanation: "No steps or exercise logged yet (or no target set)." };
      return { ratio: avg(parts), explanation: `Average of ${notes.join(" and ")}.` };
    }
    case "sleep": {
      const s = input.sleep;
      if (s.minutes === null || !s.targetMinutes) return { ratio: null, explanation: "No sleep logged for last night (or no target set)." };
      const d = sleepDurationRatio(s.minutes, s.targetMinutes);
      if (s.quality === null) return { ratio: d, explanation: `Duration ${pct(d)} of target.` };
      const q = (s.quality - 1) / 4;
      return { ratio: 0.7 * d + 0.3 * q, explanation: `70% duration (${pct(d)}) + 30% sleep quality (${s.quality}/5).` };
    }
    case "nutrition": {
      const n = input.nutrition;
      const parts: number[] = [];
      const notes: string[] = [];
      if (n.waterMl !== null && n.waterTargetMl) {
        parts.push(clamp01(n.waterMl / n.waterTargetMl));
        notes.push(`water ${pct(clamp01(n.waterMl / n.waterTargetMl))} of target`);
      }
      if (n.calories !== null && n.calorieTarget) {
        const r = clamp01(1 - Math.abs(n.calories - n.calorieTarget) / n.calorieTarget);
        parts.push(r);
        notes.push(`calories ${pct(r)} close to target (estimated)`);
      }
      if (n.proteinG !== null && n.proteinTargetG) {
        parts.push(clamp01(n.proteinG / n.proteinTargetG));
        notes.push(`protein ${pct(clamp01(n.proteinG / n.proteinTargetG))} of target (estimated)`);
      }
      if (!parts.length) return { ratio: null, explanation: "No water or meals logged yet (or no target set)." };
      return { ratio: avg(parts), explanation: `Average of ${notes.join(", ")}.` };
    }
    case "mental": {
      const m = input.mental;
      if (m.mood === null) return { ratio: null, explanation: "No mood check-in yet today." };
      const ratings = [(m.mood - 1) / 4];
      if (m.energy !== null) ratings.push((m.energy - 1) / 4);
      if (m.stress !== null) ratings.push((5 - m.stress) / 4);
      // Half the credit is for checking in at all: a hard day still counts.
      return { ratio: 0.5 + 0.5 * avg(ratings), explanation: "50% for checking in + 50% from mood, energy and stress ratings." };
    }
    case "personal": {
      const p = input.personal;
      if (p.due <= 0) return { ratio: null, explanation: "No tasks or learning habits due today." };
      if (p.checkedIn === 0) return { ratio: null, explanation: "Nothing checked off yet today. Scored once you start." };
      return { ratio: clamp01(p.done / p.due), explanation: `${p.done} of ${p.due} tasks and learning/personal-development habits done.` };
    }
  }
}

export function computeDailyScore(input: DailyScoreInput): DailyScore {
  const weights = normalizeWeights(input.weights);
  let earned = 0;
  let available = 0;
  const categories: CategoryScore[] = SCORE_CATEGORIES.map((key) => {
    const weight = weights[key];
    const { ratio, explanation } = scoreCategory(key, input);
    const eligible = ratio !== null && weight > 0;
    const points = eligible ? Math.round(ratio * weight * 10) / 10 : null;
    if (eligible) {
      earned += ratio * weight;
      available += weight;
    }
    return { key, label: SCORE_CATEGORY_LABELS[key], weight, eligible, ratio, points, explanation };
  });
  return {
    score: available > 0 ? Math.round((earned / available) * 100) : null,
    earned: Math.round(earned * 10) / 10,
    available,
    categories,
  };
}
