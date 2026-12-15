import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { OnboardingFlow } from "@/components/onboarding/onboarding-flow";
import { Logo } from "@/components/layout/logo";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export const metadata: Metadata = { title: "Welcome" };

export default async function OnboardingPage() {
  const { profile } = await requireProfile({ allowIncompleteOnboarding: true });
  if (profile.onboarding_completed_at) redirect("/dashboard");
  return (
    <div className="relative min-h-dvh">
      <div className="lo-glow pointer-events-none absolute inset-0" />
      <header className="relative flex items-center justify-between px-6 py-5">
        <Logo />
        <ThemeToggle />
      </header>
      <main className="relative mx-auto w-full max-w-xl px-4 pb-16">
        <OnboardingFlow defaultName={profile.display_name ?? ""} />
      </main>
    </div>
  );
}
