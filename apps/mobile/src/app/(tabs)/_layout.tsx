import { useEffect } from "react";
import { AppState } from "react-native";
import { Redirect, Tabs } from "expo-router";
import { Activity, Bot, Home, ListChecks, UserRound } from "lucide-react-native";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import { syncReminders } from "@/lib/notifications";

/** Mobile navigation priority: Home, Habits, Health, AI, Profile. */
export default function TabsLayout() {
  const { session, profile, loading } = useAuth();
  const { color } = useTheme();
  const tz = profile?.onboarding_completed_at ? profile.timezone : null;
  // Rebuild this phone's reminder schedule on open and whenever the app returns to the foreground.
  useEffect(() => {
    if (!session || !tz) return;
    const run = () => void syncReminders(tz).catch(() => undefined);
    run();
    const sub = AppState.addEventListener("change", (s) => s === "active" && run());
    return () => sub.remove();
  }, [session, tz]);
  if (!loading && !session) return <Redirect href="/sign-in" />;
  if (profile && !profile.onboarding_completed_at) return <Redirect href="/onboarding" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: color("accent"),
        tabBarInactiveTintColor: color("text-muted"),
        tabBarStyle: { backgroundColor: color("surface"), borderTopColor: color("border") },
        sceneStyle: { backgroundColor: color("bg") },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Home", tabBarIcon: ({ color: c, size }) => <Home color={c} size={size} /> }} />
      <Tabs.Screen name="habits" options={{ title: "Habits", tabBarIcon: ({ color: c, size }) => <ListChecks color={c} size={size} /> }} />
      <Tabs.Screen name="health" options={{ title: "Health", tabBarIcon: ({ color: c, size }) => <Activity color={c} size={size} /> }} />
      <Tabs.Screen name="ai" options={{ title: "AI", tabBarIcon: ({ color: c, size }) => <Bot color={c} size={size} /> }} />
      <Tabs.Screen name="profile" options={{ title: "Profile", tabBarIcon: ({ color: c, size }) => <UserRound color={c} size={size} /> }} />
    </Tabs>
  );
}
