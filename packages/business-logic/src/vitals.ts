/**
 * Vitals and body measurement helpers. These describe readings; they never
 * diagnose. The only interpretation offered is a safety prompt for readings
 * that commonly warrant prompt medical attention.
 */

export const CM_PER_INCH = 2.54;
export const cmToIn = (cm: number) => cm / CM_PER_INCH;
export const inToCm = (inches: number) => inches * CM_PER_INCH;

export const BODY_MEASUREMENTS = ["waist_cm", "hips_cm", "chest_cm", "arm_cm", "thigh_cm", "neck_cm", "body_fat_pct"] as const;
export type BodyMeasurement = (typeof BODY_MEASUREMENTS)[number];

export const BODY_MEASUREMENT_LABELS: Record<BodyMeasurement, string> = {
  waist_cm: "Waist",
  hips_cm: "Hips",
  chest_cm: "Chest",
  arm_cm: "Upper arm",
  thigh_cm: "Thigh",
  neck_cm: "Neck",
  body_fat_pct: "Body fat",
};

export function isBodyMeasurement(value: unknown): value is BodyMeasurement {
  return typeof value === "string" && (BODY_MEASUREMENTS as readonly string[]).includes(value);
}

/** Display value for a body measurement (cm, inches or %). */
export function formatBodyMeasurement(type: BodyMeasurement, value: number, units: "metric" | "imperial"): string {
  if (type === "body_fat_pct") return `${value.toFixed(1)}%`;
  return units === "imperial" ? `${cmToIn(value).toFixed(1)} in` : `${value.toFixed(1)} cm`;
}

export type VitalsAlert = { level: "urgent" | "check"; message: string };

/**
 * Safety prompt for a blood pressure reading. 180/120 or higher is the level
 * at which major health bodies advise re-measuring and seeking care.
 */
export function bloodPressureAlert(systolic: number, diastolic: number): VitalsAlert | null {
  if (systolic >= 180 || diastolic >= 120) {
    return {
      level: "urgent",
      message:
        "This reading is very high. Rest for 5 minutes and measure again. If it stays this high, or you have chest pain, shortness of breath, weakness, vision changes or trouble speaking, call your local emergency number now.",
    };
  }
  if (systolic < 90 && diastolic < 60) {
    return {
      level: "check",
      message: "This reading is on the low side. If you feel dizzy, faint or unwell, talk to a doctor.",
    };
  }
  return null;
}

/** Safety prompt for a resting heart rate. */
export function restingHeartRateAlert(bpm: number): VitalsAlert | null {
  if (bpm > 120 || bpm < 40) {
    return {
      level: "check",
      message:
        "This resting heart rate is outside the usual range. If it repeats, or you feel faint, short of breath or have chest discomfort, contact a doctor or emergency services.",
    };
  }
  return null;
}

export const VITALS_DISCLAIMER =
  "Readings are for your own tracking. LIFEOS does not diagnose conditions or recommend treatment; talk to a healthcare professional about your results.";
