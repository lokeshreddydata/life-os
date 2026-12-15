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
  { label: "Health", href: "/health", icon: Activity, phase: 2 },
  { label: "Nutrition", href: "/nutrition", icon: Utensils, phase: 3 },
  { label: "Sleep", href: "/sleep", icon: Moon, phase: 2 },
  { label: "Mental wellness", href: "/mind", icon: Smile, phase: 2 },
  { label: "Discipline", href: "/discipline", icon: ShieldCheck, phase: 3 },
  { label: "Goals", href: "/goals", icon: Target, phase: 3 },
  { label: "Journal", href: "/journal", icon: BookOpen, phase: 3 },
  { label: "LIFEOS Intelligence", href: "/ai", icon: Bot, phase: 5 },
  { label: "Analytics", href: "/analytics", icon: BarChart3, phase: 4 },
  { label: "Health records", href: "/records", icon: FileHeart, phase: 4 },
  { label: "Settings", href: "/settings", icon: Settings },
];
