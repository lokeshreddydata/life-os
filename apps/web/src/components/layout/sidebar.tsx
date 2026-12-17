"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronsLeft, ChevronsRight, LogOut } from "lucide-react";
import { signOut } from "@/actions/auth";
import { cn } from "@/lib/cn";
import { Logo } from "./logo";
import { activeHref, NAV } from "./nav";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export function Sidebar({ name, email }: { name: string; email: string | null }) {
  const pathname = usePathname();
  const current = activeHref(pathname);
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restore persisted preference after hydration
    setCollapsed(localStorage.getItem("lifeos-sidebar") === "collapsed");
  }, []);
  const toggle = () => {
    localStorage.setItem("lifeos-sidebar", collapsed ? "open" : "collapsed");
    setCollapsed(!collapsed);
  };

  return (
    <aside
      className={cn(
        "print:hidden",
        "sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-border bg-surface/60 backdrop-blur-xl transition-[width] duration-200 lg:flex",
        collapsed ? "w-[72px]" : "w-[248px]",
      )}
    >
      <div className={cn("flex h-16 items-center px-4", collapsed ? "justify-center" : "justify-between")}>
        <Link href="/dashboard" aria-label="LIFEOS home">
          <Logo compact={collapsed} />
        </Link>
        {!collapsed && (
          <button onClick={toggle} className="rounded-lg p-1.5 text-text-subtle hover:bg-surface-2 hover:text-text" aria-label="Collapse sidebar">
            <ChevronsLeft size={16} />
          </button>
        )}
      </div>
      {collapsed && (
        <button onClick={toggle} className="mx-auto mb-2 rounded-lg p-1.5 text-text-subtle hover:bg-surface-2 hover:text-text" aria-label="Expand sidebar">
          <ChevronsRight size={16} />
        </button>
      )}
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2" aria-label="Main">
        {NAV.map((item) => {
          const active = item.href === current;
          const Icon = item.icon;
          const content = (
            <>
              <Icon size={18} className="shrink-0" />
              {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
              {!collapsed && item.phase ? <span className="text-[10px] font-medium text-text-subtle">Phase {item.phase}</span> : null}
            </>
          );
          const base = cn(
            "flex h-9 items-center gap-3 rounded-lg px-2.5 text-[13.5px] transition-colors",
            collapsed && "justify-center px-0",
          );
          if (item.phase) {
            return (
              <span key={item.href} aria-disabled="true" title={`${item.label} arrives in Phase ${item.phase}`} className={cn(base, "cursor-default text-text-subtle/70")}>
                {content}
              </span>
            );
          }
          return (
            <Link
              key={item.href}
              href={item.href}
              title={collapsed ? item.label : undefined}
              aria-current={active ? "page" : undefined}
              className={cn(base, active ? "bg-surface-2 font-medium text-text" : "text-text-muted hover:bg-surface-2/70 hover:text-text")}
            >
              {content}
            </Link>
          );
        })}
      </nav>
      <div className={cn("border-t border-border p-3", collapsed ? "space-y-2" : "flex items-center gap-2")}>
        {!collapsed && (
          <div className="min-w-0 flex-1 px-1">
            <p className="truncate text-[13px] font-medium">{name}</p>
            {email ? <p className="truncate text-caption text-text-subtle">{email}</p> : null}
          </div>
        )}
        <div className={cn("flex", collapsed ? "flex-col items-center gap-1" : "items-center")}>
          <ThemeToggle />
          <form action={signOut}>
            <button className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-text-muted hover:bg-surface-2 hover:text-text" aria-label="Sign out" title="Sign out">
              <LogOut size={17} />
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
}
