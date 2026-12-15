import type { Metadata } from "next";
import { requireProfile } from "@/lib/auth";
import { SettingsView } from "@/components/settings/settings-view";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { profile, email } = await requireProfile();
  return <SettingsView profile={profile} email={email} />;
}
