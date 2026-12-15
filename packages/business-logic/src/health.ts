/** Body and unit calculations. */

/**
 * Body Mass Index = weight (kg) / height (m)^2.
 * BMI is a screening measurement, not a diagnosis.
 */
export function calculateBmi(weightKg: number, heightCm: number): number | null {
  if (!(weightKg > 0) || !(heightCm > 0)) return null;
  const m = heightCm / 100;
  return Math.round((weightKg / (m * m)) * 10) / 10;
}

export type BmiBand = "below" | "healthy" | "above" | "high";

/** WHO adult BMI bands. Wording is deliberately neutral. */
export function bmiBand(bmi: number): { band: BmiBand; label: string } {
  if (bmi < 18.5) return { band: "below", label: "Below the healthy range" };
  if (bmi < 25) return { band: "healthy", label: "Within the healthy range" };
  if (bmi < 30) return { band: "above", label: "Above the healthy range" };
  return { band: "high", label: "Well above the healthy range" };
}

export const BMI_DISCLAIMER =
  "BMI is a screening measurement, not a diagnosis. It does not account for muscle mass, age, sex or ethnicity. Talk to a healthcare professional about your individual health.";

export const KG_PER_LB = 0.45359237;
export const ML_PER_FL_OZ = 29.5735295625;

export const kgToLb = (kg: number) => kg / KG_PER_LB;
export const lbToKg = (lb: number) => lb * KG_PER_LB;
export const mlToFlOz = (ml: number) => ml / ML_PER_FL_OZ;
export const flOzToMl = (oz: number) => oz * ML_PER_FL_OZ;

export function cmToFeetInches(cm: number): { feet: number; inches: number } {
  const totalIn = cm / 2.54;
  let feet = Math.floor(totalIn / 12);
  let inches = Math.round(totalIn - feet * 12);
  if (inches === 12) {
    feet += 1;
    inches = 0;
  }
  return { feet, inches };
}

export const feetInchesToCm = (feet: number, inches: number) => (feet * 12 + inches) * 2.54;

export function formatWeight(kg: number, units: "metric" | "imperial"): string {
  return units === "imperial" ? `${kgToLb(kg).toFixed(1)} lb` : `${kg.toFixed(1)} kg`;
}

export function formatVolume(ml: number, units: "metric" | "imperial"): string {
  if (units === "imperial") return `${Math.round(mlToFlOz(ml))} fl oz`;
  return ml >= 1000 ? `${(ml / 1000).toFixed(ml % 1000 === 0 ? 0 : 1)} L` : `${Math.round(ml)} ml`;
}

export function formatHeight(cm: number, units: "metric" | "imperial"): string {
  if (units === "imperial") {
    const { feet, inches } = cmToFeetInches(cm);
    return `${feet}′ ${inches}″`;
  }
  return `${Math.round(cm)} cm`;
}

/** "7h 30m" */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}
