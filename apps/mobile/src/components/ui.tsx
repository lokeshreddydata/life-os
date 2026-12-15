import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type PressableProps,
  type TextInputProps,
  type ViewProps,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@/lib/theme";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export function Screen({ children, scroll = true, onRefresh }: { children: ReactNode; scroll?: boolean; onRefresh?: ReactNode }) {
  return (
    <SafeAreaView className="flex-1 bg-bg" edges={["top"]}>
      {scroll ? (
        <ScrollView contentContainerClassName="gap-4 px-4 pb-10 pt-2" keyboardShouldPersistTaps="handled" refreshControl={onRefresh as never}>
          {children}
        </ScrollView>
      ) : (
        <View className="flex-1 px-4">{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Card({ className, ...props }: ViewProps & { className?: string }) {
  return <View className={cx("rounded-2xl border border-border bg-surface p-4", className)} {...props} />;
}

export function H1({ children }: { children: ReactNode }) {
  return <Text className="text-headline font-semibold tracking-tight text-text">{children}</Text>;
}
export function H2({ children }: { children: ReactNode }) {
  return <Text className="text-[16px] font-semibold text-text">{children}</Text>;
}
export function Muted({ children, className }: { children: ReactNode; className?: string }) {
  return <Text className={cx("text-[13px] text-text-muted", className)}>{children}</Text>;
}

type Variant = "primary" | "secondary" | "ghost" | "danger";
const variantBox: Record<Variant, string> = {
  primary: "bg-accent",
  secondary: "bg-surface-2 border border-border",
  ghost: "",
  danger: "bg-danger/10 border border-danger/30",
};
const variantText: Record<Variant, string> = {
  primary: "text-accent-fg",
  secondary: "text-text",
  ghost: "text-text-muted",
  danger: "text-danger",
};

export function Button({
  title,
  variant = "primary",
  loading,
  disabled,
  className,
  small,
  ...props
}: PressableProps & { title: string; variant?: Variant; loading?: boolean; className?: string; small?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      className={cx(
        "flex-row items-center justify-center rounded-xl active:opacity-80",
        small ? "h-9 px-3" : "h-12 px-5",
        variantBox[variant],
        (disabled || loading) && "opacity-50",
        className,
      )}
      {...props}
    >
      {loading ? <ActivityIndicator size="small" /> : <Text className={cx("font-semibold", small ? "text-[13px]" : "text-[15px]", variantText[variant])}>{title}</Text>}
    </Pressable>
  );
}

export function Input({ className, ...props }: TextInputProps & { className?: string }) {
  const { color } = useTheme();
  return (
    <TextInput
      placeholderTextColor={color("text-subtle")}
      className={cx("h-12 rounded-xl border border-border bg-surface px-3.5 text-[15px] text-text", className)}
      {...props}
    />
  );
}

export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <View className="gap-1.5">
      <Text className="text-[13px] font-medium text-text-muted">{label}</Text>
      {children}
      {error ? <Text className="text-caption text-danger">{error}</Text> : hint ? <Text className="text-caption text-text-subtle">{hint}</Text> : null}
    </View>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      className={cx("rounded-full border px-3.5 py-2", selected ? "border-accent bg-accent/10" : "border-border bg-surface")}
    >
      <Text className={cx("text-[13px]", selected ? "text-accent" : "text-text-muted")}>{label}</Text>
    </Pressable>
  );
}

export function Banner({ message, tone = "danger" }: { message?: string | null; tone?: "danger" | "success" }) {
  if (!message) return null;
  return (
    <View className={cx("rounded-xl border px-3.5 py-2.5", tone === "danger" ? "border-danger/30 bg-danger/10" : "border-success/30 bg-success/10")}>
      <Text className={cx("text-[13px]", tone === "danger" ? "text-danger" : "text-success")}>{message}</Text>
    </View>
  );
}

export function Logo() {
  return (
    <View className="flex-row items-center gap-2.5">
      <View className="h-8 w-8 items-center justify-center rounded-[10px] bg-accent">
        <View className="h-3 w-3 rounded-full border-2 border-white" />
      </View>
      <Text className="text-[15px] font-semibold tracking-[2px] text-text">LIFEOS</Text>
    </View>
  );
}
