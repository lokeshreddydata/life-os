import { useState } from "react";
import { Text, View } from "react-native";
import Svg, { Circle, Line, Path, Rect } from "react-native-svg";
import type { SeriesPoint } from "@lifeos/business-logic";
import type { ColorToken } from "@lifeos/shared-ui";
import { useTheme } from "@/lib/theme";

/**
 * Small dependency-free chart for the mobile health screens. Days without
 * data are gaps (no bar, a break in the line), never zeros.
 */
export function TrendChart({
  data,
  kind,
  colorToken,
  target,
  domain,
  height = 140,
  label,
}: {
  data: SeriesPoint[];
  kind: "bar" | "line";
  colorToken: ColorToken;
  target?: number | null;
  domain?: [number, number];
  height?: number;
  label: string;
}) {
  const { color } = useTheme();
  const [width, setWidth] = useState(0);
  const values = data.map((p) => p.value).filter((v): v is number => v !== null);
  const lo = domain?.[0] ?? 0;
  const hi = domain?.[1] ?? Math.max(1, target ?? 0, ...values) * 1.1;
  const pad = 6;
  const y = (v: number) => pad + (1 - (v - lo) / (hi - lo || 1)) * (height - pad * 2);
  const step = data.length ? width / data.length : 0;
  const x = (i: number) => i * step + step / 2;

  // Line path with breaks at missing days.
  let path = "";
  let penDown = false;
  data.forEach((p, i) => {
    if (p.value === null) {
      penDown = false;
      return;
    }
    path += `${penDown ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)} `;
    penDown = true;
  });

  const first = data[0]?.date;
  const last = data[data.length - 1]?.date;
  const fmt = (d?: string) => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : "");

  return (
    <View accessible accessibilityLabel={label}>
      <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 ? (
          <Svg width={width} height={height}>
            <Line x1={0} x2={width} y1={y(lo)} y2={y(lo)} stroke={color("border")} strokeWidth={1} />
            {target ? (
              <Line x1={0} x2={width} y1={y(target)} y2={y(target)} stroke={color("text-subtle")} strokeDasharray="4 4" strokeWidth={1} />
            ) : null}
            {kind === "bar"
              ? data.map((p, i) =>
                  p.value === null ? null : (
                    <Rect
                      key={p.date}
                      x={x(i) - Math.min(10, step * 0.32)}
                      width={Math.min(20, step * 0.64)}
                      y={y(p.value)}
                      height={Math.max(1, y(lo) - y(p.value))}
                      rx={3}
                      fill={color(colorToken, 0.85)}
                    />
                  ),
                )
              : null}
            {kind === "line" ? (
              <>
                <Path d={path} stroke={color(colorToken)} strokeWidth={2} fill="none" />
                {data.map((p, i) => (p.value === null ? null : <Circle key={p.date} cx={x(i)} cy={y(p.value)} r={data.length > 31 ? 2 : 3} fill={color(colorToken)} />))}
              </>
            ) : null}
          </Svg>
        ) : null}
      </View>
      <View className="mt-1 flex-row justify-between">
        <Text className="text-[11px] text-text-subtle">{fmt(first)}</Text>
        {target ? <Text className="text-[11px] text-text-subtle">- - target</Text> : null}
        <Text className="text-[11px] text-text-subtle">{fmt(last)}</Text>
      </View>
    </View>
  );
}
