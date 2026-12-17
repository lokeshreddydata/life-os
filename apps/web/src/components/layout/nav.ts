import {
  Activity,
  BarChart3,
  Bot,
  BookOpen,
  FileHeart,
  Home,
  ListChecks,
  Moon,
  Settings,
  ShieldCheck,
  Smile,
  Target,
  Utensils,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Modules not built yet are shown, disabled, with the phase they arrive in. */
  phase?: number;
}

export const NAV: NavItem[] = [
  { label: "Home", href: "/dashboard", icon: Home },
  { label: "Habits", href: "/habits", icon: ListChecks },
  { label: "Health", href: "/health", icon: Activity },
  { label: "Nutrition", href: "/nutrition", icon: Utensils, phase: 3 },
  { label: "Sleep", href: "/health/sleep", icon: Moon },
  { label: "Mental wellness", href: "/mind", icon: Smile },
  { label: "Discipline", href: "/discipline", icon: ShieldCheck, phase: 3 },
  { label: "Goals", href: "/goals", icon: Target, phase: 3 },
  { label: "Journal", href: "/journal", icon: BookOpen, phase: 3 },
  { label: "LIFEOS Intelligence", href: "/ai", icon: Bot, phase: 5 },
  { label: "Analytics", href: "/analytics", icon: BarChart3, phase: 4 },
  { label: "Health records", href: "/records", icon: FileHeart, phase: 4 },
  { label: "Settings", href: "/settings", icon: Settings },
];

/** The nav item for a path: the longest href that matches, so /health/sleep highlights Sleep, not Health. */
export function activeHref(pathname: string, items: { href: string }[] = NAV): string | null {
  let best: string | null = null;
  for (const item of items) {
    if ((pathname === item.href || pathname.startsWith(`${item.href}/`)) && (!best || item.href.length > best.length)) best = item.href;
  }
  return best;
}
