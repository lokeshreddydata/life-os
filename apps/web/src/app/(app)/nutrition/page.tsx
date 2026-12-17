import type { Metadata } from "next";
import { Beef, Utensils } from "lucide-react";
import { macroSplit, parseTrendRange } from "@lifeos/business-logic";
import { getNutritionHistory } from "@lifeos/database";
import { deleteMealAction } from "@/actions/lifestyle";
import { requireProfile } from "@/lib/auth";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader, RangeTabs } from "@/components/health/range-tabs";
import { Stat, StatGrid } from "@/components/health/stat";
import { TrendChart } from "@/components/health/trend-chart";
import { MealForm } from "@/components/lifestyle/forms";
import { ConfirmDelete } from "@/components/lifestyle/confirm-delete";

export const metadata: Metadata = { title: "Nutrition" };

const MEAL_LABEL: Record<string, string> = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snack" };
const g = (v: number | null) => (v === null ? null : `${Math.round(v)} g`);
const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

export default async function NutritionPage({ searchParams }: PageProps<"/nutrition">) {
  const { supabase } = await requireProfile();
  const range = parseTrendRange((await searchParams).range);
  const n = await getNutritionHistory(supabase, range);
  const t = n.today.totals;
  const split = macroSplit(t);
  const past = n.entries.filter((e) => e.log_date !== n.range.to).slice(0, 40);

  return (
    <div className="space-y-5 lo-fade-in">
      <PageHeader title="Nutrition" subtitle="What you ate, with calories and macros when you know them. Estimates are fine.">
        <RangeTabs basePath="/nutrition" current={range} />
      </PageHeader>

      <StatGrid>
        <Stat
          label="Today"
          value={t.calories === null ? null : `${t.calories.toLocaleString()} kcal`}
          sub={
            t.meals === 0
              ? "No meals logged today"
              : t.mealsWithoutCalories
                ? `${t.mealsWithoutCalories} of ${t.meals} meals without calories`
                : n.calorieTarget
                  ? `of ${n.calorieTarget.toLocaleString()} kcal target`
                  : `${t.meals} ${t.meals === 1 ? "meal" : "meals"}`
          }
        />
        <Stat label="Protein today" value={g(t.protein)} sub={n.proteinTarget ? `of ${n.proteinTarget} g target` : "No protein target"} />
        <Stat
          label="Average calories"
          value={n.calorieStats.average === null ? null : `${Math.round(n.calorieStats.average).toLocaleString()} kcal`}
          sub={n.calorieStats.loggedDays ? `Over ${n.calorieStats.loggedDays} days with calories` : "No calories logged yet"}
        />
        <Stat
          label="Near calorie target"
          value={n.calorieTargetDays?.logged ? `${n.calorieTargetDays.met} / ${n.calorieTargetDays.logged}` : null}
          sub={n.calorieTarget ? "Days within 10%" : "Set a target in Settings"}
        />
      </StatGrid>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader icon={<Utensils size={16} />} title="Calories" subtitle={`Last ${range} days · days without calorie numbers are blank`} />
          {n.calorieStats.loggedDays ? (
            <TrendChart data={n.calories} kind="bar" color="var(--color-nutrition)" format="integer" unit="kcal" target={n.calorieTarget} valueName="Calories" label={`Bar chart of daily calories for the last ${range} days`} height={220} />
          ) : (
            <EmptyState icon={<Utensils size={22} />} title="No calories logged in this range" body="Meals without numbers still count as logged meals." />
          )}
        </Card>
        <Card>
          <CardHeader icon={<Beef size={16} />} title="Protein" subtitle={`Last ${range} days`} />
          {n.proteinStats.loggedDays ? (
            <TrendChart data={n.protein} kind="bar" color="var(--color-activity)" format="integer" unit="g" target={n.proteinTarget} valueName="Protein" label={`Bar chart of daily protein for the last ${range} days`} height={220} />
          ) : (
            <EmptyState icon={<Beef size={22} />} title="No protein logged in this range" />
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Log a meal" />
          <MealForm today={n.range.to} />
        </Card>
        <Card>
          <CardHeader
            title="Today"
            subtitle={
              split
                ? `Protein ${split.protein}% · carbs ${split.carbs}% · fat ${split.fat}% of calories`
                : t.meals
                  ? `${g(t.carbs) ?? "—"} carbs · ${g(t.fat) ?? "—"} fat`
                  : undefined
            }
          />
          {n.today.meals.length ? (
            <ul className="divide-y divide-border">
              {n.today.meals.map((m) => (
                <li key={m.id} className="flex items-center gap-3 py-2.5">
                  <Badge>{MEAL_LABEL[m.meal_type]}</Badge>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-medium">{m.description}</p>
                    <p className="truncate text-caption text-text-muted">
                      {[m.calories !== null ? `${m.calories} kcal` : "No calories", m.protein_g !== null ? `${Math.round(Number(m.protein_g))} g protein` : null, m.is_estimated ? "estimate" : null]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <ConfirmDelete action={deleteMealAction.bind(null, m.id)} label={`Delete ${m.description}`} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-4 text-center text-[13px] text-text-subtle">No meals logged today.</p>
          )}
        </Card>
      </div>

      {past.length ? (
        <Card>
          <CardHeader title="Earlier meals" subtitle={`In the last ${range} days`} />
          <ul className="divide-y divide-border">
            {past.map((m) => (
              <li key={m.id} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-medium">{m.description}</p>
                  <p className="truncate text-caption text-text-muted">
                    {day(m.log_date)} · {MEAL_LABEL[m.meal_type]}
                    {m.calories !== null ? ` · ${m.calories} kcal` : ""}
                  </p>
                </div>
                <ConfirmDelete action={deleteMealAction.bind(null, m.id)} label={`Delete ${m.description}`} />
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <p className="pb-2 text-caption text-text-subtle">LIFEOS tracks what you log. It doesn&apos;t give diet prescriptions; talk to a dietitian or doctor for personal advice.</p>
    </div>
  );
}
