/**
 * Input validation shared by web, mobile and Edge Functions. The database
 * enforces the same limits with CHECK constraints; validating here gives
 * friendly messages before a request is sent.
 */
import { z } from "zod";
import { HABIT_CATEGORIES, HABIT_FREQUENCIES, HABIT_LOG_STATUSES, SCORE_CATEGORIES } from "@lifeos/types";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD");
const timeHHMM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use the format HH:MM");
const timezone = z.string().refine((tz) => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}, "Unknown timezone");
const rating = z.number().int().min(1).max(5);
const optionalNumber = <T extends z.ZodNumber>(schema: T) => schema.nullable().optional();

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------
export const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email address");
export const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(72, "Use at most 72 characters");

export const signInSchema = z.object({ email: emailSchema, password: z.string().min(1, "Enter your password") });
export const signUpSchema = z.object({
  displayName: z.string().trim().min(1, "Tell us what to call you").max(80),
  email: emailSchema,
  password: passwordSchema,
});
export const forgotPasswordSchema = z.object({ email: emailSchema });
export const updatePasswordSchema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: "Passwords do not match", path: ["confirm"] });

// ---------------------------------------------------------------------------
// Profile & onboarding
// ---------------------------------------------------------------------------
export const scoreWeightsSchema = z
  .object(Object.fromEntries(SCORE_CATEGORIES.map((k) => [k, z.number().min(0).max(100)])) as Record<
    (typeof SCORE_CATEGORIES)[number],
    z.ZodNumber
  >)
  .refine((w) => Object.values(w).some((v) => v > 0), "At least one weight must be above zero");

export const onboardingSchema = z.object({
  displayName: z.string().trim().min(1, "Tell us what to call you").max(80),
  dateOfBirth: isoDate.nullable().optional(),
  heightCm: optionalNumber(z.number().min(50, "Height looks too low").max(272, "Height looks too high")),
  weightKg: optionalNumber(z.number().min(20, "Weight looks too low").max(400, "Weight looks too high")),
  unitSystem: z.enum(["metric", "imperial"]),
  timezone,
  sleepTargetMinutes: z.number().int().min(180).max(900),
  waterTargetMl: z.number().int().min(250).max(10000),
  stepTarget: optionalNumber(z.number().int().min(100).max(100000)),
  exerciseTargetMinutes: optionalNumber(z.number().int().min(5).max(600)),
  fitnessGoals: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  starterHabits: z.array(z.string().trim().min(1).max(120)).max(10).default([]),
});
export type OnboardingInput = z.infer<typeof onboardingSchema>;

export const profileUpdateSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  dateOfBirth: isoDate.nullable().optional(),
  heightCm: optionalNumber(z.number().min(50).max(272)),
  unitSystem: z.enum(["metric", "imperial"]).optional(),
  timezone: timezone.optional(),
  theme: z.enum(["system", "light", "dark"]).optional(),
  sleepTargetMinutes: optionalNumber(z.number().int().min(180).max(900)),
  waterTargetMl: optionalNumber(z.number().int().min(250).max(10000)),
  stepTarget: optionalNumber(z.number().int().min(100).max(100000)),
  exerciseTargetMinutes: optionalNumber(z.number().int().min(5).max(600)),
  calorieTarget: optionalNumber(z.number().int().min(500).max(10000)),
  proteinTargetG: optionalNumber(z.number().int().min(1).max(1000)),
  scoreWeights: scoreWeightsSchema.optional(),
  aiEnabled: z.boolean().optional(),
  aiIncludeJournal: z.boolean().optional(),
});
export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;

// ---------------------------------------------------------------------------
// Habits
// ---------------------------------------------------------------------------
export const habitSchema = z
  .object({
    name: z.string().trim().min(1, "Give the habit a name").max(120),
    description: z.string().trim().max(1000).nullable().optional(),
    category: z.enum(HABIT_CATEGORIES),
    frequency: z.enum(HABIT_FREQUENCIES),
    weekdays: z.array(z.number().int().min(1).max(7)).max(7).default([]),
    timesPerWeek: optionalNumber(z.number().int().min(1).max(7)),
    intervalDays: optionalNumber(z.number().int().min(2).max(365)),
    startDate: isoDate.optional(),
    targetValue: optionalNumber(z.number().positive().max(100000)),
    targetUnit: z.string().trim().max(30).nullable().optional(),
    reminderEnabled: z.boolean().default(false),
    reminderTime: timeHHMM.nullable().optional(),
    goalId: z.string().uuid().nullable().optional(),
  })
  .superRefine((h, ctx) => {
    if (h.frequency === "weekdays" && h.weekdays.length === 0)
      ctx.addIssue({ code: "custom", path: ["weekdays"], message: "Pick at least one day" });
    if (h.frequency === "weekly" && !h.timesPerWeek)
      ctx.addIssue({ code: "custom", path: ["timesPerWeek"], message: "How many times per week?" });
    if (h.frequency === "custom" && !h.intervalDays)
      ctx.addIssue({ code: "custom", path: ["intervalDays"], message: "Repeat every how many days?" });
    if (h.reminderEnabled && !h.reminderTime)
      ctx.addIssue({ code: "custom", path: ["reminderTime"], message: "Choose a reminder time" });
  });
export type HabitInput = z.infer<typeof habitSchema>;

export const habitLogSchema = z.object({
  habitId: z.string().uuid(),
  logDate: isoDate,
  status: z.enum(HABIT_LOG_STATUSES),
  value: optionalNumber(z.number().min(0).max(100000)),
  note: z.string().trim().max(500).nullable().optional(),
});
export type HabitLogInput = z.infer<typeof habitLogSchema>;

// ---------------------------------------------------------------------------
// Quick logs
// ---------------------------------------------------------------------------
export const waterLogSchema = z.object({ amountMl: z.number().int().min(1).max(5000), logDate: isoDate });
export const weightLogSchema = z.object({ weightKg: z.number().min(20).max(400), logDate: isoDate });
export const stepsLogSchema = z.object({ steps: z.number().int().min(0).max(200000), logDate: isoDate });
export const exerciseLogSchema = z.object({
  workoutType: z.string().trim().min(1).max(60),
  durationMinutes: z.number().int().min(1).max(1440),
  intensity: z.enum(["low", "moderate", "high"]).nullable().optional(),
  logDate: isoDate,
});
export const sleepLogSchema = z.object({
  wakeDate: isoDate,
  bedtime: timeHHMM,
  wakeTime: timeHHMM,
  quality: rating.nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});
export const restingHeartRateSchema = z.object({
  bpm: z.number({ error: "Enter beats per minute." }).int("Use a whole number.").min(20, "Enter 20 to 250 bpm.").max(250, "Enter 20 to 250 bpm."),
  logDate: isoDate,
});
export const bloodPressureSchema = z
  .object({
    systolic: z.number({ error: "Enter the top number." }).int("Use a whole number.").min(50, "Top number: 50 to 300.").max(300, "Top number: 50 to 300."),
    diastolic: z.number({ error: "Enter the bottom number." }).int("Use a whole number.").min(20, "Bottom number: 20 to 200.").max(200, "Bottom number: 20 to 200."),
    pulse: optionalNumber(z.number().int().min(20).max(250)),
    logDate: isoDate,
  })
  .refine((v) => v.systolic > v.diastolic, { path: ["diastolic"], message: "The bottom number should be lower than the top number." });
export const BODY_MEASUREMENT_TYPES = ["waist_cm", "hips_cm", "chest_cm", "arm_cm", "thigh_cm", "neck_cm", "body_fat_pct"] as const;
export const bodyMeasurementSchema = z
  .object({ type: z.enum(BODY_MEASUREMENT_TYPES), value: z.number({ error: "Enter a number." }), logDate: isoDate })
  .superRefine((v, ctx) => {
    const [lo, hi] = v.type === "body_fat_pct" ? [2, 75] : [10, 300];
    if (v.value < lo || v.value > hi) ctx.addIssue({ code: "custom", path: ["value"], message: v.type === "body_fat_pct" ? "Enter 2 to 75%." : "Enter a realistic measurement." });
  });
export const moodLogSchema = z.object({
  logDate: isoDate,
  mood: rating,
  stress: rating.nullable().optional(),
  energy: rating.nullable().optional(),
  meditationMinutes: optionalNumber(z.number().int().min(0).max(1440)),
  notes: z.string().trim().max(1000).nullable().optional(),
});
export const taskSchema = z.object({
  title: z.string().trim().min(1, "Add a title").max(200),
  dueDate: isoDate.nullable().optional(),
  priority: z.enum(["low", "medium", "high"]).default("medium"),
  goalId: z.string().uuid().nullable().optional(),
});

/** Flattens zod issues into { field: message } for forms. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

export { z };

/* ---------------------------------------------------------------- Phase 3 */

const optionalMacro = (max: number) => z.number().min(0, "Can't be negative.").max(max, `Up to ${max}.`).nullable().optional();

export const MEAL_TYPES = ["breakfast", "lunch", "dinner", "snack"] as const;
export const mealSchema = z.object({
  mealType: z.enum(MEAL_TYPES),
  description: z.string().trim().min(1, "Describe what you ate.").max(500),
  calories: z.number().int("Use a whole number.").min(0).max(10000, "Up to 10,000 kcal.").nullable().optional(),
  proteinG: optionalMacro(1000),
  carbsG: optionalMacro(2000),
  fatG: optionalMacro(1000),
  isEstimated: z.boolean().default(true),
  notes: z.string().trim().max(1000).nullable().optional(),
  logDate: isoDate,
});
export type MealInput = z.infer<typeof mealSchema>;

export const DISCIPLINE_CATEGORIES = ["alcohol", "smoking", "cannabis", "screen_time", "unwanted_habit", "personal_challenge", "other"] as const;
export const DISCIPLINE_MODES = ["reduce", "abstain", "track"] as const;
export const disciplineTrackerSchema = z
  .object({
    name: z.string().trim().min(1, "Give it a name.").max(80),
    category: z.enum(DISCIPLINE_CATEGORIES),
    unit: z.string().trim().min(1).max(30).default("times"),
    goalMode: z.enum(DISCIPLINE_MODES),
    dailyLimit: z.number().min(0).max(10000).nullable().optional(),
    startedOn: isoDate,
  })
  .superRefine((v, ctx) => {
    if (v.goalMode === "reduce" && (v.dailyLimit === null || v.dailyLimit === undefined))
      ctx.addIssue({ code: "custom", path: ["dailyLimit"], message: "Set a daily limit to reduce towards." });
  });
export type DisciplineTrackerInput = z.infer<typeof disciplineTrackerSchema>;

export const disciplineLogSchema = z.object({
  trackerId: z.string().uuid(),
  logDate: isoDate,
  quantity: z.number().min(0, "Can't be negative.").max(10000),
  isRelapse: z.boolean().default(false),
  contextNote: z.string().trim().max(1000).nullable().optional(),
});
export type DisciplineLogInput = z.infer<typeof disciplineLogSchema>;

export const GOAL_TIMEFRAMES = ["daily", "weekly", "monthly", "long_term"] as const;
export const GOAL_STATUSES = ["active", "completed", "paused", "abandoned"] as const;
export const goalSchema = z
  .object({
    title: z.string().trim().min(1, "Give your goal a title.").max(160),
    description: z.string().trim().max(2000).nullable().optional(),
    timeframe: z.enum(GOAL_TIMEFRAMES),
    priority: z.enum(["low", "medium", "high"]).default("medium"),
    startDate: isoDate,
    targetDate: isoDate.nullable().optional(),
    habitIds: z.array(z.string().uuid()).max(20).default([]),
  })
  .superRefine((v, ctx) => {
    if (v.targetDate && v.targetDate < v.startDate) ctx.addIssue({ code: "custom", path: ["targetDate"], message: "The target date must be after the start date." });
  });
export type GoalInput = z.infer<typeof goalSchema>;

export const journalSchema = z.object({
  kind: z.enum(["journal", "gratitude"]),
  entryDate: isoDate,
  title: z.string().trim().max(160).nullable().optional(),
  body: z.string().trim().min(1, "Write something first.").max(20000, "Entries can be up to 20,000 characters."),
  mood: rating.nullable().optional(),
});
export type JournalInput = z.infer<typeof journalSchema>;

// ---------------------------------------------------------------- health records

export const RECORD_CATEGORIES = ["blood_test", "medical_report", "prescription", "scan", "other"] as const;
export const RECORD_CATEGORY_LABELS: Record<(typeof RECORD_CATEGORIES)[number], string> = {
  blood_test: "Blood test",
  medical_report: "Medical report",
  prescription: "Prescription",
  scan: "Scan",
  other: "Other",
};
export const RECORD_MIME_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/heic", "text/plain"] as const;
export type RecordMimeType = (typeof RECORD_MIME_TYPES)[number];
export const MAX_RECORD_BYTES = 25 * 1024 * 1024;

export const recordSchema = z.object({
  title: z.string().trim().min(1, "Give the record a title.").max(160),
  category: z.enum(RECORD_CATEGORIES),
  recordDate: isoDate.nullable().optional(),
  tags: z
    .array(z.string().trim().min(1).max(40, "Tags can be up to 40 characters."))
    .max(20, "Up to 20 tags.")
    .default([]),
  notes: z.string().trim().max(2000, "Notes can be up to 2,000 characters.").nullable().optional(),
});
export type RecordInput = z.infer<typeof recordSchema>;

/** "A, b ,, c" -> ["a", "b", "c"]: lower case (so search can match them exactly), de-duplicated. */
export function parseTags(text: string): string[] {
  return [...new Set(text.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))];
}

/**
 * The file type from its first bytes, so a renamed file can't pretend to be
 * something else. Returns null when the content isn't an allowed type.
 */
export function sniffRecordMime(bytes: Uint8Array): RecordMimeType | null {
  const at = (i: number, ...sig: number[]) => sig.every((b, k) => bytes[i + k] === b);
  if (at(0, 0x25, 0x50, 0x44, 0x46, 0x2d)) return "application/pdf"; // %PDF-
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp"; // RIFF....WEBP
  if (at(4, 0x66, 0x74, 0x79, 0x70)) {
    const brand = String.fromCharCode(...bytes.slice(8, 12));
    if (["heic", "heix", "hevc", "heim", "heis", "mif1", "msf1"].includes(brand)) return "image/heic";
    return null;
  }
  // Plain text: valid UTF-8 without NUL or other binary control bytes.
  if (!bytes.length) return null;
  for (const b of bytes.slice(0, 4096)) if (b === 0 || (b < 0x09) || (b > 0x0d && b < 0x20 && b !== 0x1b)) return null;
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes.slice(0, 4096));
  } catch {
    // A multi-byte character cut at 4096 bytes is fine; anything else is not text.
    try {
      new TextDecoder("utf-8", { fatal: true }).decode(bytes.slice(0, 4093));
    } catch {
      return null;
    }
  }
  const head = new TextDecoder().decode(bytes.slice(0, 512)).trimStart().toLowerCase();
  // HTML or SVG saved as .txt is refused, so nothing can run as a page.
  if (head.startsWith("<!doctype") || head.startsWith("<html") || head.startsWith("<svg") || head.startsWith("<?xml")) return null;
  return "text/plain";
}

/** A storage-safe file name: letters, digits, dot, dash, underscore; at most 100 characters. */
export function safeFileName(name: string): string {
  const base = name.normalize("NFKD").replace(/[^\w.\-]+/g, "_").replace(/_+/g, "_").replace(/^[._]+/, "");
  return (base || "file").slice(-100);
}

// ---------------------------------------------------------------------------
// Reminders and quiet hours (Phase 6)
// ---------------------------------------------------------------------------
export const REMINDER_KINDS = ["morning_routine", "water", "exercise", "meal", "evening_habits", "sleep", "daily_review", "custom"] as const;

export const reminderSchema = z
  .object({
    reminderType: z.enum(REMINDER_KINDS),
    title: z.string().trim().min(1, "Give it a name").max(120),
    timeOfDay: timeHHMM,
    daysOfWeek: z.array(z.number().int().min(1).max(7)).min(1, "Pick at least one day").max(7),
    repeatEveryMinutes: optionalNumber(z.number().int().min(15, "At least 15 minutes").max(720)),
    endTime: timeHHMM.nullable().optional(),
    isEnabled: z.boolean().default(true),
  })
  .superRefine((r, ctx) => {
    if (r.repeatEveryMinutes && !r.endTime) ctx.addIssue({ code: "custom", path: ["endTime"], message: "Repeat until what time?" });
    if (r.repeatEveryMinutes && r.endTime && r.endTime <= r.timeOfDay)
      ctx.addIssue({ code: "custom", path: ["endTime"], message: "End time must be after the start time" });
  });
export type ReminderInput = z.infer<typeof reminderSchema>;

export const notificationPrefsSchema = z
  .object({
    pushEnabled: z.boolean(),
    quietHoursStart: timeHHMM.nullable().optional(),
    quietHoursEnd: timeHHMM.nullable().optional(),
    maxPerDay: z.coerce.number().int().min(0).max(48),
  })
  .superRefine((p, ctx) => {
    if (!!p.quietHoursStart !== !!p.quietHoursEnd)
      ctx.addIssue({ code: "custom", path: ["quietHoursEnd"], message: "Set both a start and an end for quiet hours, or neither" });
  });
export type NotificationPrefsInput = z.infer<typeof notificationPrefsSchema>;
