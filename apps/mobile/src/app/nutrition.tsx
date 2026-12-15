import { useCallback, useState } from "react";
import { Text, View } from "react-native";
import { localDate } from "@lifeos/business-logic";
import { addMeal, deleteMeal, getNutritionHistory } from "@lifeos/database";
import { mealSchema } from "@lifeos/validation";
import { Banner, Button, Card, Chip, Field, H2, Input, Muted, Screen } from "@/components/ui";
import { TrendChart } from "@/components/trend-chart";
import { RemoveButton, ScreenHeader } from "@/components/screen-header";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { useLoader } from "@/lib/use-loader";

const MEALS = [
  { v: "breakfast", l: "Breakfast" },
  { v: "lunch", l: "Lunch" },
  { v: "dinner", l: "Dinner" },
  { v: "snack", l: "Snack" },
] as const;

const num = (s: string) => (s.trim() === "" ? null : Number(s));

export default function Nutrition() {
  const { profile } = useAuth();
  const tz = profile?.timezone ?? "UTC";
  const { data: n, msg, setMsg, busy, run } = useLoader(useCallback(() => getNutritionHistory(supabase, 7), []));
  const [mealType, setMealType] = useState<(typeof MEALS)[number]["v"]>("lunch");
  const [description, setDescription] = useState("");
  const [calories, setCalories] = useState("");
  const [protein, setProtein] = useState("");

  const t = n?.today.totals;
  return (
    <Screen>
      <ScreenHeader title="Nutrition" subtitle="Numbers are optional; blanks are never counted as zero." />
      {msg ? <Banner message={msg.text} tone={msg.ok ? "success" : "danger"} /> : null}
      {n && t ? (
        <Card className="gap-3">
          <H2>Today</H2>
          <View className="flex-row gap-2">
            <View className="flex-1 rounded-xl bg-surface-2 px-3 py-2.5">
              <Text className="text-caption text-text-muted">Calories</Text>
              <Text className="text-[18px] font-semibold text-text">{t.calories === null ? "—" : `${t.calories} kcal`}</Text>
              <Text className="text-[11px] text-text-subtle">
                {t.meals === 0 ? "No meals yet" : t.mealsWithoutCalories ? `${t.mealsWithoutCalories} of ${t.meals} without calories` : n.calorieTarget ? `of ${n.calorieTarget}` : `${t.meals} meals`}
              </Text>
            </View>
            <View className="flex-1 rounded-xl bg-surface-2 px-3 py-2.5">
              <Text className="text-caption text-text-muted">Protein</Text>
              <Text className="text-[18px] font-semibold text-text">{t.protein === null ? "—" : `${Math.round(t.protein)} g`}</Text>
              <Text className="text-[11px] text-text-subtle">{n.proteinTarget ? `of ${n.proteinTarget} g` : "No target"}</Text>
            </View>
          </View>
          {n.calorieStats.loggedDays ? (
            <TrendChart data={n.calories} kind="bar" colorToken="nutrition" target={n.calorieTarget} label="Calories, last 7 days" height={110} />
          ) : null}
        </Card>
      ) : (
        <Muted>Loading…</Muted>
      )}
      <Card className="gap-3">
        <H2>Log a meal</H2>
        <View className="flex-row flex-wrap gap-2">
          {MEALS.map((m) => <Chip key={m.v} label={m.l} selected={mealType === m.v} onPress={() => setMealType(m.v)} />)}
        </View>
        <Field label="What did you eat?"><Input value={description} onChangeText={setDescription} placeholder="Rice, dal and salad" /></Field>
        <View className="flex-row gap-3">
          <View className="flex-1"><Field label="kcal (optional)"><Input value={calories} onChangeText={setCalories} keyboardType="number-pad" /></Field></View>
          <View className="flex-1"><Field label="Protein g (optional)"><Input value={protein} onChangeText={setProtein} keyboardType="decimal-pad" /></Field></View>
        </View>
        <Button title="Add meal" loading={busy} onPress={async () => {
          const p = mealSchema.safeParse({ mealType, description, calories: num(calories), proteinG: num(protein), isEstimated: true, logDate: localDate(tz) });
          if (!p.success) return setMsg({ text: p.error.issues[0]?.message ?? "Check the meal.", ok: false });
          if (await run(() => addMeal(supabase, p.data), "Meal saved.")) {
            setDescription("");
            setCalories("");
            setProtein("");
          }
        }} />
      </Card>
      {n?.today.meals.length ? (
        <Card>
          <H2>Today's meals</H2>
          {n.today.meals.map((m) => (
            <View key={m.id} className="flex-row items-center border-b border-border py-2.5">
              <View className="flex-1 pr-2">
                <Text className="text-[14px] font-medium text-text">{m.description}</Text>
                <Text className="text-caption text-text-muted">
                  {MEALS.find((x) => x.v === m.meal_type)?.l} · {m.calories === null ? "No calories" : `${m.calories} kcal`}
                </Text>
              </View>
              <RemoveButton label={m.description} onConfirm={() => void run(() => deleteMeal(supabase, m.id), "Meal removed.")} />
            </View>
          ))}
        </Card>
      ) : null}
      <Muted className="text-caption">LIFEOS doesn't give diet prescriptions; talk to a dietitian or doctor for personal advice.</Muted>
    </Screen>
  );
}
