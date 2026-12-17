"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bot, Home, ListChecks, Activity, UserRound } from "lucide-react";
import { cn } from "@/lib/cn";
import { Logo } from "./logo";
import { ThemeToggle } from "@/components/ui/theme-toggle";

/** Mobile-first navigation: Home, Habits, Health, AI, Profile. */
const TABS = [
  { label: "Home", href: "/dashboard", icon: Home },
  { label: "Habits", href: "/habits", icon: ListChecks },
  { label: "Health", href: "/health", icon: Activity },
  { label: "AI", href: "/ai", icon: Bot, phase: 5 },
  { label: "Profile", href: "/settings", icon: UserRound },
];

export function MobileTopBar() {
  return (
    <header className="print:hidden sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-bg/80 px-4 backdrop-blur-xl lg:hidden">
      <Link href="/dashboard" aria-label="LIFEOS home">
        <Logo />
      </Link>
      <ThemeToggle />
    </header>
  );
}

export function MobileTabBar() {
  const pathname = usePathname();
  return (
    <nav
      className="print:hidden fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
      aria-label="Main"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = pathname.startsWith(t.href);
          const cls = cn("flex h-14 flex-col items-center justify-center gap-0.5 text-[10.5px]", active ? "text-accent" : "text-text-muted");
          return (
            <li key={t.href}>
              {t.phase ? (
                <span aria-disabled="true" title={`Arrives in Phase ${t.phase}`} className={cn(cls, "text-text-subtle/60")}>
                  <Icon size={20} />
                  {t.label}
                </span>
              ) : (
                <Link href={t.href} className={cls} aria-current={active ? "page" : undefined}>
                  <Icon size={20} />
                  {t.label}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
