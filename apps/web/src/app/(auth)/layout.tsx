import { ThemeToggle } from "@/components/ui/theme-toggle";
import { Logo } from "@/components/layout/logo";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="relative flex min-h-dvh flex-col">
      <div className="lo-glow pointer-events-none absolute inset-0" />
      <header className="relative flex items-center justify-between px-6 py-5">
        <Logo />
        <ThemeToggle />
      </header>
      <main className="relative flex flex-1 items-center justify-center px-4 pb-16">
        <div className="w-full max-w-[400px] lo-fade-in">{children}</div>
      </main>
      <footer className="relative pb-6 text-center text-caption text-text-subtle">
        Take Control. Track Progress. Transform Life.
      </footer>
    </div>
  );
}
