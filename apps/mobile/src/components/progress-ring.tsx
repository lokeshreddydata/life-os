import type { ReactNode } from "react";
import { View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Stop } from "react-native-svg";
import { useTheme } from "@/lib/theme";

export function ProgressRing({ value, size = 120, stroke = 10, children }: { value: number | null; size?: number; stroke?: number; children?: ReactNode }) {
  const { color } = useTheme();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = value === null ? 0 : Math.max(0, Math.min(100, value));
  return (
    <View style={{ width: size, height: size }} className="items-center justify-center" accessibilityLabel={value === null ? "No score yet" : `Score ${value} of 100`}>
      <Svg width={size} height={size} style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
        <Defs>
          <LinearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={color("accent")} />
            <Stop offset="1" stopColor={color("accent-2")} />
          </LinearGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color("surface-2")} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="url(#ring)"
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${c}`}
          strokeDashoffset={c - (pct / 100) * c}
        />
      </Svg>
      {children}
    </View>
  );
}
