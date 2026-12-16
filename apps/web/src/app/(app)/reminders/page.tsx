import type { Metadata } from "next";
import Link from "next/link";
import { Bell, CalendarClock, HeartPulse, ListChecks, Smartphone } from "lucide-react";
import { describeReminder, localDate, planNotifications } from "@lifeos/business-logic";
import { getHealthConnect, getNotificationPrefs, habitsWithReminders, listReminders } from "@lifeos/database";
import { requireProfile } from "@/lib/auth";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/health/range-tabs";
import { ConfirmDelete } from "@/components/lifestyle/confirm-delete";
import { AddReminderForm, PrefsForm, ReminderSwitch } from "@/components/reminders/reminder-forms";
import { deleteHealthConnectDataAction, deleteReminderAction, disconnectHealthConnectAction } from "@/actions/reminders";

export const metadata: Metadata = { title: "Reminders" };

const fmtDay = (d: string, today: string) =>
  d === today ? "Today" : new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const fmtWhen = (iso: string, tz: string) => new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: tz });

export default async function RemindersPage() {
  const { supabase, profile } = await requireProfile();
  const [reminders, habits, prefsRow, hc] = await Promise.all([listReminders(supabase), habitsWithReminders(supabase), getNotificationPrefs(supabase), getHealthConnect(supabase)]);
  const prefs = prefsRow ?? { push_enabled: false, quiet_hours_start: null, quiet_hours_end: null, max_per_day: 6 };
  const today = localDate(profile.timezone);
  const upcoming = planNotifications({ reminders, habits, prefs, tz: profile.timezone, now: new Date(), days: 3, limit: 12 });

  return (
    <div className="space-y-5 lo-fade-in">
      <PageHeader title="Reminders" subtitle="Gentle nudges for water, habits, sleep and more, delivered by the LIFEOS Android app." />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Notifications" icon={<Bell size={16} />} subtitle="Quiet hours and a daily limit apply to every reminder." />
          <PrefsForm prefs={prefs} />
          <p className="mt-4 flex items-start gap-2 text-caption text-text-subtle">
            <Smartphone size={13} className="mt-0.5 shrink-0" />
            Reminders are scheduled on your phone by the LIFEOS app, after you allow notifications there. The web app does not send notifications.
          </p>
        </Card>

        <Card>
          <CardHeader title="Coming up" icon={<CalendarClock size={16} />} subtitle="What your phone will show over the next 3 days." />
          {!prefs.push_enabled ? (
            <p className="text-[14px] text-text-muted">Reminders to your phone are off.</p>
          ) : upcoming.length === 0 ? (
            <p className="text-[14px] text-text-muted">Nothing scheduled. Add a reminder or a habit reminder.</p>
          ) : (
            <ul aria-label="Upcoming reminders" className="divide-y divide-border">
              {upcoming.map((p) => (
                <li key={p.key} className="flex items-center justify-between py-2 text-[14px]">
                  <span>{p.title}</span>
                  <span className="text-text-muted">
                    {fmtDay(p.date, today)}, {p.time}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Your reminders" icon={<Bell size={16} />} />
          {reminders.length === 0 ? (
            <p className="mb-4 text-[14px] text-text-muted">No reminders yet.</p>
          ) : (
            <ul aria-label="Reminders" className="mb-5 divide-y divide-border">
              {reminders.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-medium">{r.title}</p>
                    <p className="text-caption text-text-muted">{describeReminder(r)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <ReminderSwitch id={r.id} enabled={r.is_enabled} title={r.title} />
                    <ConfirmDelete action={deleteReminderAction.bind(null, r.id)} label={`Delete reminder ${r.title}`} />
                  </div>
                </li>
              ))}
            </ul>
          )}
          <h3 className="mb-3 text-[13px] font-semibold text-text-muted">Add a reminder</h3>
          <AddReminderForm />
        </Card>

        <div className="space-y-5">
          <Card>
            <CardHeader title="Habit reminders" icon={<ListChecks size={16} />} subtitle="Set on each habit. Skipped on days the habit isn't scheduled or is already logged." />
            {habits.length === 0 ? (
              <p className="text-[14px] text-text-muted">
                No habit has a reminder. <Link href="/habits" className="text-accent hover:underline">Add one on a habit</Link>.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {habits.map((h) => (
                  <li key={h.id} className="flex justify-between py-2 text-[14px]">
                    <span>{h.name}</span>
                    <span className="text-text-muted">{h.reminder_time?.slice(0, 5)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card aria-label="Health Connect">
            <CardHeader
              title="Android Health Connect"
              icon={<HeartPulse size={16} />}
              action={hc?.status === "connected" ? <Badge tone="success">Connected</Badge> : <Badge>Not connected</Badge>}
            />
            {hc?.status === "connected" ? (
              <div className="space-y-2 text-[14px]">
                <p>Reads: {hc.scopes.join(", ") || "nothing"}.</p>
                <p className="text-text-muted">{hc.last_synced_at ? `Last synced ${fmtWhen(hc.last_synced_at, profile.timezone)}.` : "Not synced yet."}</p>
                {hc.last_error ? <p className="text-warning">Last sync problem: {hc.last_error}</p> : null}
              </div>
            ) : (
              <p className="text-[14px] text-text-muted">
                Import steps, sleep, weight, resting heart rate and workouts from your Android phone. Connect it in the LIFEOS Android app (Profile, Connected apps). Read only: LIFEOS never writes to Health Connect.
              </p>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-3 text-[13px]">
              {hc?.status === "connected" ? <ConfirmDelete action={disconnectHealthConnectAction} label="Disconnect Health Connect" text="Disconnect" /> : null}
              {hc ? (
                <span className="inline-flex items-center gap-1.5 text-text-muted">
                  Delete imported data <ConfirmDelete action={deleteHealthConnectDataAction} label="Delete data imported from Health Connect" text="Delete imported data" />
                </span>
              ) : null}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
