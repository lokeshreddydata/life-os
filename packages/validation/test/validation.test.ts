import { describe, expect, it } from "vitest";
import * as v from "../src";
import { habitSchema, onboardingSchema, signUpSchema, sleepLogSchema, fieldErrors, scoreWeightsSchema } from "../src";

describe("validation", () => {
  it("validates sign-up", () => {
    expect(signUpSchema.safeParse({ displayName: "Sam", email: "SAM@Example.com ", password: "longenough" }).success).toBe(true);
    const bad = signUpSchema.safeParse({ displayName: "", email: "nope", password: "short" });
    expect(bad.success).toBe(false);
    if (!bad.success) expect(Object.keys(fieldErrors(bad.error)).sort()).toEqual(["displayName", "email", "password"]);
  });
  it("requires weekdays for weekday habits", () => {
    const r = habitSchema.safeParse({ name: "Gym", category: "fitness", frequency: "weekdays", weekdays: [] });
    expect(r.success).toBe(false);
    expect(habitSchema.safeParse({ name: "Gym", category: "fitness", frequency: "weekdays", weekdays: [1, 3] }).success).toBe(true);
  });
  it("keeps sensitive onboarding fields optional", () => {
    const r = onboardingSchema.safeParse({
      displayName: "Sam", unitSystem: "metric", timezone: "Asia/Kolkata", sleepTargetMinutes: 480, waterTargetMl: 2500,
    });
    expect(r.success).toBe(true);
    expect(onboardingSchema.safeParse({ displayName: "Sam", unitSystem: "metric", timezone: "Nowhere/Land", sleepTargetMinutes: 480, waterTargetMl: 2500 }).success).toBe(false);
  });
  it("validates sleep times and score weights", () => {
    expect(sleepLogSchema.safeParse({ wakeDate: "2026-12-15", bedtime: "23:30", wakeTime: "07:00" }).success).toBe(true);
    expect(sleepLogSchema.safeParse({ wakeDate: "2026-12-15", bedtime: "25:00", wakeTime: "07:00" }).success).toBe(false);
    expect(scoreWeightsSchema.safeParse({ habits: 0, activity: 0, sleep: 0, nutrition: 0, mental: 0, personal: 0 }).success).toBe(false);
  });
});

describe("vitals and body schemas", async () => {
  const { bloodPressureSchema, restingHeartRateSchema, bodyMeasurementSchema } = await import("../src");
  it("validates blood pressure pairs", () => {
    expect(bloodPressureSchema.safeParse({ systolic: 120, diastolic: 80, logDate: "2026-12-15" }).success).toBe(true);
    expect(bloodPressureSchema.safeParse({ systolic: 80, diastolic: 120, logDate: "2026-12-15" }).success).toBe(false);
    expect(bloodPressureSchema.safeParse({ systolic: 400, diastolic: 80, logDate: "2026-12-15" }).success).toBe(false);
  });
  it("validates heart rate and body measurements", () => {
    expect(restingHeartRateSchema.safeParse({ bpm: 62, logDate: "2026-12-15" }).success).toBe(true);
    expect(restingHeartRateSchema.safeParse({ bpm: 62.5, logDate: "2026-12-15" }).success).toBe(false);
    expect(bodyMeasurementSchema.safeParse({ type: "waist_cm", value: 82, logDate: "2026-12-15" }).success).toBe(true);
    expect(bodyMeasurementSchema.safeParse({ type: "body_fat_pct", value: 90, logDate: "2026-12-15" }).success).toBe(false);
    expect(bodyMeasurementSchema.safeParse({ type: "shoe_size", value: 9, logDate: "2026-12-15" }).success).toBe(false);
  });
});

describe("phase 3 schemas", () => {
  it("meal calories optional, never coerced to zero", () => {
    const r = v.mealSchema.parse({ mealType: "lunch", description: "Dal", calories: null, proteinG: null, logDate: "2026-12-01" });
    expect(r.calories).toBeNull();
    expect(v.mealSchema.safeParse({ mealType: "lunch", description: "", logDate: "2026-12-01" }).success).toBe(false);
  });
  it("reduce trackers need a daily limit", () => {
    const base = { name: "Phone", category: "screen_time", unit: "min", startedOn: "2026-12-01" };
    expect(v.disciplineTrackerSchema.safeParse({ ...base, goalMode: "reduce", dailyLimit: null }).success).toBe(false);
    expect(v.disciplineTrackerSchema.safeParse({ ...base, goalMode: "reduce", dailyLimit: 60 }).success).toBe(true);
    expect(v.disciplineTrackerSchema.safeParse({ ...base, goalMode: "abstain", dailyLimit: null }).success).toBe(true);
  });
  it("journal entries need text", () => {
    expect(v.journalSchema.safeParse({ kind: "journal", entryDate: "2026-12-01", body: "  " }).success).toBe(false);
    expect(v.journalSchema.safeParse({ kind: "gratitude", entryDate: "2026-12-01", body: "Sun" }).success).toBe(true);
  });
});
