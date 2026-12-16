import type { HcImport } from "@lifeos/business-logic";

/**
 * Health Connect exists only on Android, and only in the LIFEOS app build
 * (not Expo Go or the web build). This stub is used everywhere else;
 * health-connect.android.ts is the real one.
 */
export const HC_RECORD_TYPES = ["Steps", "SleepSession", "Weight", "RestingHeartRate", "ExerciseSession"] as const;
export type HcRecordType = (typeof HC_RECORD_TYPES)[number];

export type HcAvailability = "available" | "needs_update" | "not_installed" | "unsupported";

export async function hcAvailability(): Promise<HcAvailability> {
  return "unsupported";
}
export async function hcRequestPermissions(): Promise<HcRecordType[]> {
  return [];
}
export async function hcRead(_types: HcRecordType[], _since: Date, _tz: string): Promise<HcImport> {
  return { metrics: [], sleep: [], workouts: [] };
}
export async function hcRevoke(): Promise<void> {}
export function hcOpenSettings(): void {}
