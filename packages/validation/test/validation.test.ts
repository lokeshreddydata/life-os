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

describe("health records", () => {
  const bytes = (...b: number[]) => new Uint8Array(b);
  it("sniffs allowed types from content", () => {
    expect(v.sniffRecordMime(new TextEncoder().encode("%PDF-1.7\n"))).toBe("application/pdf");
    expect(v.sniffRecordMime(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg");
    expect(v.sniffRecordMime(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0))).toBe("image/png");
    expect(v.sniffRecordMime(new TextEncoder().encode("RIFF1234WEBPVP8 "))).toBe("image/webp");
    expect(v.sniffRecordMime(new Uint8Array([0, 0, 0, 24, ...new TextEncoder().encode("ftypheic")]))).toBe("image/heic");
    expect(v.sniffRecordMime(new TextEncoder().encode("Haemoglobin 13.5 g/dL — normal range"))).toBe("text/plain");
  });
  it("refuses executables, html and binary text", () => {
    expect(v.sniffRecordMime(new TextEncoder().encode("MZ\x90\x00\x03"))).toBeNull();
    expect(v.sniffRecordMime(new TextEncoder().encode("<!DOCTYPE html><script>"))).toBeNull();
    expect(v.sniffRecordMime(new TextEncoder().encode("  <svg onload=x>"))).toBeNull();
    expect(v.sniffRecordMime(new Uint8Array(0))).toBeNull();
    expect(v.sniffRecordMime(bytes(0xc3, 0x28, 0x41))).toBeNull();
  });
  it("validates metadata, tags and names", () => {
    expect(v.recordSchema.safeParse({ title: " ", category: "scan" }).success).toBe(false);
    expect(v.recordSchema.parse({ title: "CBC", category: "blood_test" }).tags).toEqual([]);
    expect(v.parseTags("Thyroid, 2026 ,, thyroid")).toEqual(["thyroid", "2026"]);
    expect(v.safeFileName("../../etc/passwd")).toBe("etc_passwd");
    expect(v.safeFileName("Blood test (Dec).pdf")).toBe("Blood_test_Dec_.pdf");
  });
});
