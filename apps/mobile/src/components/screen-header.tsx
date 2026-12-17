import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { useTheme } from "@/lib/theme";

/** Title row with a back button for stack screens outside the tabs. */
export function ScreenHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  const { color } = useTheme();
  return (
    <View className="gap-1 pt-2">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)"))}
        className="-ml-1 flex-row items-center self-start py-1"
      >
        <ChevronLeft size={20} color={color("text-muted")} />
        <Text className="text-[14px] text-text-muted">Back</Text>
      </Pressable>
      <Text className="text-headline font-semibold tracking-tight text-text">{title}</Text>
      {subtitle ? <Text className="text-[13px] text-text-muted">{subtitle}</Text> : null}
    </View>
  );
}

export function RemoveButton({ label, onConfirm }: { label: string; onConfirm: () => void }) {
  return <ConfirmRemove label={label} onConfirm={onConfirm} />;
}

function ConfirmRemove({ label, onConfirm }: { label: string; onConfirm: () => void }) {
  const [confirm, setConfirm] = useState(false);
  return confirm ? (
    <View className="flex-row gap-2">
      <Pressable accessibilityRole="button" onPress={onConfirm} className="rounded-lg bg-danger/10 px-2.5 py-1.5">
        <Text className="text-[12px] font-medium text-danger">Delete</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => setConfirm(false)} className="px-2 py-1.5">
        <Text className="text-[12px] text-text-muted">Keep</Text>
      </Pressable>
    </View>
  ) : (
    <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${label}`} onPress={() => setConfirm(true)} className="px-2 py-1.5">
      <Text className="text-[12px] text-text-subtle">Remove</Text>
    </Pressable>
  );
}
