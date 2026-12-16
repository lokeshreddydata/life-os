"use client";
import { useState, useTransition, type ReactNode } from "react";
import { Download, LogOut, ShieldAlert } from "lucide-react";
import { cmToFeetInches, feetInchesToCm, flOzToMl, mlToFlOz } from "@lifeos/business-logic";
import { DEFAULT_SCORE_WEIGHTS, SCORE_CATEGORIES, SCORE_CATEGORY_LABELS, type Profile, type ScoreWeights } from "@lifeos/types";
import { deleteAccountAction, updateProfileAction } from "@/actions/profile";
import { signOut } from "@/actions/auth";
import type { ActionState } from "@/actions/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, FormError, FormNotice, Input, Select } from "@/components/ui/field";
import { applyTheme } from "@/components/ui/theme-toggle";

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Card className="grid gap-6 md:grid-cols-[220px_1fr]">
      <div>
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {description ? <p className="mt-1 text-[13px] text-text-muted">{description}</p> : null}
      </div>
      <div className="space-y-4">{children}</div>
    </Card>
  );
}

function useSave() {
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionState>({});
  const save = (payload: unknown) => start(async () => setState(await updateProfileAction(payload)));
  return { pending, state, save };
}

function Status({ state }: { state: ActionState }) {
  return state.error ? <FormError message={state.error} /> : <FormNotice message={state.ok ? state.message : null} />;
}

const num = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : Number(v));

export function SettingsView({ profile, email }: { profile: Profile; email: string | null }) {
  const imperial = profile.unit_system === "imperial";
  const ft = profile.height_cm ? cmToFeetInches(Number(profile.height_cm)) : null;
  const timezones = (() => {
    try {
      return (Intl as unknown as { supportedValuesOf(k: string): string[] }).supportedValuesOf("timeZone");
    } catch {
      return [profile.timezone];
    }
  })();

  const p = useSave();
  const t = useSave();
  const w = useSave();
  const pr = useSave();
  const [weights, setWeights] = useState<ScoreWeights>({ ...DEFAULT_SCORE_WEIGHTS, ...(profile.score_weights as Partial<ScoreWeights>) });
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [deleting, startDelete] = useTransition();
  const [deleteError, setDeleteError] = useState<string | null>(null);

  return (
    <div className="space-y-5 lo-fade-in">
      <div>
        <h1 className="text-headline font-semibold tracking-tight">Settings</h1>
        <p className="text-sm text-text-muted">{email ? `Signed in as ${email}` : "Your profile, targets and privacy."}</p>
      </div>

      <Section title="Profile" description="Only your name is required. Everything else is optional.">
        <form
          action={(f) => {
            const theme = f.get("theme") as "system" | "light" | "dark";
            applyTheme(theme);
            const unitSystem = f.get("unitSystem") as "metric" | "imperial";
            const heightCm = imperial
              ? f.get("heightFt") || f.get("heightIn")
                ? Math.round(feetInchesToCm(Number(f.get("heightFt") || 0), Number(f.get("heightIn") || 0)) * 10) / 10
                : null
              : num(f.get("heightCm"));
            p.save({
              displayName: f.get("displayName"),
              dateOfBirth: (f.get("dateOfBirth") as string) || null,
              heightCm,
              unitSystem,
              timezone: f.get("timezone"),
              theme,
            });
          }}
          className="space-y-4"
        >
          <Status state={p.state} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" htmlFor="displayName" error={p.state.fieldErrors?.displayName}>
              <Input id="displayName" name="displayName" defaultValue={profile.display_name ?? ""} required maxLength={80} />
            </Field>
            <Field label="Date of birth (optional)" htmlFor="dateOfBirth">
              <Input id="dateOfBirth" name="dateOfBirth" type="date" defaultValue={profile.date_of_birth ?? ""} />
            </Field>
            {imperial ? (
              <div className="grid grid-cols-2 gap-2">
                <Field label="Height (ft)" htmlFor="heightFt" error={p.state.fieldErrors?.heightCm}>
                  <Input id="heightFt" name="heightFt" type="number" min={1} max={8} defaultValue={ft?.feet ?? ""} />
                </Field>
                <Field label="(in)" htmlFor="heightIn">
                  <Input id="heightIn" name="heightIn" type="number" min={0} max={11} defaultValue={ft?.inches ?? ""} />
                </Field>
              </div>
            ) : (
              <Field label="Height (cm, optional)" htmlFor="heightCm" error={p.state.fieldErrors?.heightCm}>
                <Input id="heightCm" name="heightCm" type="number" step="0.1" defaultValue={profile.height_cm ?? ""} />
              </Field>
            )}
            <Field label="Units" htmlFor="unitSystem">
              <Select id="unitSystem" name="unitSystem" defaultValue={profile.unit_system}>
                <option value="metric">Metric (kg, cm, ml)</option>
                <option value="imperial">Imperial (lb, ft, fl oz)</option>
              </Select>
            </Field>
            <Field label="Timezone" htmlFor="timezone" error={p.state.fieldErrors?.timezone}>
              <Select id="timezone" name="timezone" defaultValue={profile.timezone}>
                {timezones.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz.replace(/_/g, " ")}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Theme" htmlFor="theme">
              <Select id="theme" name="theme" defaultValue={profile.theme}>
                <option value="system">Match device</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </Select>
            </Field>
          </div>
          <div className="flex justify-end">
            <Button type="submit" loading={p.pending}>Save profile</Button>
          </div>
        </form>
      </Section>

      <Section title="Daily targets" description="Leave a target empty to stop scoring that metric. Nothing is ever scored as zero just because it's missing.">
        <form
          action={(f) => {
            const water = num(f.get("water"));
            t.save({
              waterTargetMl: water === null ? null : Math.round(imperial ? flOzToMl(water) : water),
              sleepTargetMinutes: f.get("sleep") ? Math.round(Number(f.get("sleep")) * 60) : null,
              stepTarget: num(f.get("steps")),
              exerciseTargetMinutes: num(f.get("exercise")),
              calorieTarget: num(f.get("calories")),
              proteinTargetG: num(f.get("protein")),
            });
          }}
          className="space-y-4"
        >
          <Status state={t.state} />
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={`Water (${imperial ? "fl oz" : "ml"})`} htmlFor="water" error={t.state.fieldErrors?.waterTargetMl}>
              <Input id="water" name="water" type="number" defaultValue={profile.water_target_ml ? Math.round(imperial ? mlToFlOz(profile.water_target_ml) : profile.water_target_ml) : ""} />
            </Field>
            <Field label="Sleep (hours)" htmlFor="sleep" error={t.state.fieldErrors?.sleepTargetMinutes}>
              <Input id="sleep" name="sleep" type="number" step="0.25" defaultValue={profile.sleep_target_minutes ? profile.sleep_target_minutes / 60 : ""} />
            </Field>
            <Field label="Steps" htmlFor="steps" error={t.state.fieldErrors?.stepTarget}>
              <Input id="steps" name="steps" type="number" defaultValue={profile.step_target ?? ""} />
            </Field>
            <Field label="Exercise (min)" htmlFor="exercise" error={t.state.fieldErrors?.exerciseTargetMinutes}>
              <Input id="exercise" name="exercise" type="number" defaultValue={profile.exercise_target_minutes ?? ""} />
            </Field>
            <Field label="Calories (kcal)" htmlFor="calories" error={t.state.fieldErrors?.calorieTarget}>
              <Input id="calories" name="calories" type="number" defaultValue={profile.calorie_target ?? ""} />
            </Field>
            <Field label="Protein (g)" htmlFor="protein" error={t.state.fieldErrors?.proteinTargetG}>
              <Input id="protein" name="protein" type="number" defaultValue={profile.protein_target_g ?? ""} />
            </Field>
          </div>
          <div className="flex justify-end">
            <Button type="submit" loading={t.pending}>Save targets</Button>
          </div>
        </form>
      </Section>

      <Section title="LIFEOS score" description="Points per category. The score is scaled to 100 using only categories with data each day.">
        <Status state={w.state} />
        <div className="grid gap-3 sm:grid-cols-3">
          {SCORE_CATEGORIES.map((k) => (
            <Field key={k} label={SCORE_CATEGORY_LABELS[k]} htmlFor={`w-${k}`}>
              <Input
                id={`w-${k}`}
                type="number"
                min={0}
                max={100}
                value={weights[k]}
                onChange={(e) => setWeights({ ...weights, [k]: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })}
              />
            </Field>
          ))}
        </div>
        <div className="flex items-center justify-between">
          <p className="text-[13px] text-text-muted">Total: {total} points</p>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setWeights(DEFAULT_SCORE_WEIGHTS)}>Reset to defaults</Button>
            <Button loading={w.pending} disabled={total <= 0} onClick={() => w.save({ scoreWeights: weights })}>Save weights</Button>
          </div>
        </div>
      </Section>

      <Section title="Privacy" description="Your journals and medical records are never shared with AI unless you explicitly allow it.">
        <Status state={pr.state} />
        <form
          action={(f) => pr.save({ aiEnabled: f.get("aiEnabled") === "on", aiIncludeJournal: f.get("aiIncludeJournal") === "on" })}
          className="space-y-3"
        >
          <label className="flex items-start justify-between gap-4 rounded-xl border border-border p-3.5">
            <span>
              <span className="block text-[14px] font-medium">Enable LIFEOS Intelligence</span>
              <span className="block text-[13px] text-text-muted">
                Lets the AI assistant read daily totals for the period you ask about (sleep, water, steps, exercise, weight, mood, calories, habit check-ins), your habit names, goal titles and targets. Notes, meal descriptions and health records are never sent. Off by default.
              </span>
            </span>
            <input type="checkbox" name="aiEnabled" defaultChecked={profile.ai_enabled} className="mt-1 h-4 w-4 accent-[var(--color-accent)]" />
          </label>
          <label className="flex items-start justify-between gap-4 rounded-xl border border-border p-3.5">
            <span>
              <span className="block text-[14px] font-medium">Include journal entries in AI analysis</span>
              <span className="block text-[13px] text-text-muted">Off by default. When on, entries from the period you ask about (up to 10, shortened) are sent only when your question is about your journal, feelings or gratitude.</span>
            </span>
            <input type="checkbox" name="aiIncludeJournal" defaultChecked={profile.ai_include_journal} className="mt-1 h-4 w-4 accent-[var(--color-accent)]" />
          </label>
          <div className="flex justify-end">
            <Button type="submit" loading={pr.pending}>Save privacy settings</Button>
          </div>
        </form>
      </Section>

      <Section title="Your data" description="You own your data. Export it anytime, or delete your account and everything in it.">
        <div className="flex flex-wrap gap-2">
          <a href="/settings/export" download>
            <Button variant="secondary" type="button">
              <Download size={16} /> Export all data (JSON)
            </Button>
          </a>
          <form action={signOut}>
            <Button variant="secondary" type="submit">
              <LogOut size={16} /> Sign out
            </Button>
          </form>
          <Button variant="danger" type="button" onClick={() => setDeleteOpen(true)}>
            <ShieldAlert size={16} /> Delete account
          </Button>
        </div>
      </Section>

      <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)} title="Delete your LIFEOS account?">
        <div className="space-y-4">
          <p className="text-sm text-text-muted">
            This permanently deletes your account, every log, habit, measurement, journal entry and uploaded record. It cannot be undone. Consider exporting your data first.
          </p>
          <FormError message={deleteError} />
          <Field label='Type "DELETE" to confirm' htmlFor="confirm-delete">
            <Input id="confirm-delete" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>Cancel</Button>
            <Button
              variant="danger"
              disabled={confirm !== "DELETE"}
              loading={deleting}
              onClick={() =>
                startDelete(async () => {
                  const r = await deleteAccountAction(confirm);
                  if (r?.error) setDeleteError(r.error);
                })
              }
            >
              Delete permanently
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
