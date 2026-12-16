import {
  getGrantedPermissions,
  getSdkStatus,
  initialize,
  openHealthConnectSettings,
  readRecords,
  requestPermission,
  revokeAllPermissions,
  SdkAvailabilityStatus,
} from "react-native-health-connect";
import { mapHealthConnect, type HcImport } from "@lifeos/business-logic";

/** Android: reads Health Connect records (read-only; LIFEOS never writes to Health Connect). */
export const HC_RECORD_TYPES = ["Steps", "SleepSession", "Weight", "RestingHeartRate", "ExerciseSession"] as const;
export type HcRecordType = (typeof HC_RECORD_TYPES)[number];
export type HcAvailability = "available" | "needs_update" | "not_installed" | "unsupported";

let ready = false;
async function ensure(): Promise<void> {
  if (!ready) ready = await initialize();
  if (!ready) throw new Error("Health Connect could not start on this phone.");
}

export async function hcAvailability(): Promise<HcAvailability> {
  try {
    const s = await getSdkStatus();
    if (s === SdkAvailabilityStatus.SDK_AVAILABLE) return "available";
    if (s === SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) return "needs_update";
    return "not_installed";
  } catch {
    // The native module is missing (e.g. Expo Go): this build can't use Health Connect.
    return "unsupported";
  }
}

/** Shows Android's permission screen; returns the types the user allowed. */
export async function hcRequestPermissions(): Promise<HcRecordType[]> {
  await ensure();
  await requestPermission(HC_RECORD_TYPES.map((recordType) => ({ accessType: "read" as const, recordType })));
  const granted = await getGrantedPermissions();
  return HC_RECORD_TYPES.filter((t) => granted.some((g) => "recordType" in g && g.recordType === t && g.accessType === "read"));
}

async function readAll<T>(type: HcRecordType, since: Date): Promise<T[]> {
  const out: T[] = [];
  let pageToken: string | undefined;
  do {
    const res = await readRecords(type, {
      timeRangeFilter: { operator: "after", startTime: since.toISOString() },
      pageSize: 1000,
      pageToken,
    });
    out.push(...(res.records as unknown as T[]));
    pageToken = res.pageToken || undefined;
  } while (pageToken && out.length < 20000);
  return out;
}

/** Reads the allowed types since `since` and maps them to LIFEOS rows. */
export async function hcRead(types: HcRecordType[], since: Date, tz: string): Promise<HcImport> {
  await ensure();
  const has = (t: HcRecordType) => types.includes(t);
  const [steps, sleep, weight, restingHeartRate, exercise] = await Promise.all([
    has("Steps") ? readAll<never>("Steps", since) : [],
    has("SleepSession") ? readAll<never>("SleepSession", since) : [],
    has("Weight") ? readAll<never>("Weight", since) : [],
    has("RestingHeartRate") ? readAll<never>("RestingHeartRate", since) : [],
    has("ExerciseSession") ? readAll<never>("ExerciseSession", since) : [],
  ]);
  return mapHealthConnect({ steps, sleep, weight, restingHeartRate, exercise }, tz);
}

export async function hcRevoke(): Promise<void> {
  await ensure();
  await revokeAllPermissions();
}

export function hcOpenSettings(): void {
  openHealthConnectSettings();
}
