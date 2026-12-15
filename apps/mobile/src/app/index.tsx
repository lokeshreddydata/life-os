import { Redirect } from "expo-router";
import { ActivityIndicator, Text, View } from "react-native";
import { useAuth } from "@/lib/auth";
import { isConfigured } from "@/lib/supabase";

/** Entry: route to sign-in, onboarding or Home based on the session. */
export default function Index() {
  const { loading, session, profile } = useAuth();
  if (!isConfigured) {
    return (
      <View className="flex-1 items-center justify-center bg-bg px-8">
        <Text className="text-center text-[15px] text-text">
          LIFEOS is not configured. Copy apps/mobile/.env.example to .env and set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY.
        </Text>
      </View>
    );
  }
  if (loading || (session && !profile)) {
    return (
      <View className="flex-1 items-center justify-center bg-bg">
        <ActivityIndicator />
      </View>
    );
  }
  if (!session) return <Redirect href="/sign-in" />;
  if (!profile?.onboarding_completed_at) return <Redirect href="/onboarding" />;
  return <Redirect href="/(tabs)" />;
}
