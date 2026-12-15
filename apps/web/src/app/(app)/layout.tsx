import { requireProfile } from "@/lib/auth";
import { Sidebar } from "@/components/layout/sidebar";
import { MobileTabBar, MobileTopBar } from "@/components/layout/mobile-nav";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { profile, email } = await requireProfile();
  return (
    <div className="flex min-h-dvh">
      <Sidebar name={profile.display_name ?? "You"} email={email} />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileTopBar />
        <main className="mx-auto w-full max-w-[1240px] flex-1 px-4 pb-28 pt-6 sm:px-6 lg:px-10 lg:pb-12 lg:pt-10">{children}</main>
      </div>
      <MobileTabBar />
    </div>
  );
}
