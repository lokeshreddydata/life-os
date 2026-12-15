import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildTokensCss, colorTokens, COLOR_TOKEN_NAMES, rgb } from "../src";

describe("design tokens", () => {
  it("light and dark define the same tokens", () => {
    expect(Object.keys(colorTokens.dark).sort()).toEqual([...COLOR_TOKEN_NAMES].sort());
  });
  it("tokens.css is in sync with tokens.ts", () => {
    const css = readFileSync(new URL("../src/tokens.css", import.meta.url), "utf8");
    expect(css).toBe(buildTokensCss());
  });
  it("tailwind preset covers every colour token", () => {
    const preset = readFileSync(new URL("../tailwind-preset.cjs", import.meta.url), "utf8");
    for (const n of COLOR_TOKEN_NAMES) expect(preset).toContain(`"${n}"`);
  });
  it("text has strong contrast on background in both themes", () => {
    const lum = (t: string) => {
      const [r, g, b] = t.split(" ").map((v) => {
        const c = Number(v) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    for (const theme of ["light", "dark"] as const) {
      const a = lum(colorTokens[theme].text);
      const b = lum(colorTokens[theme].surface);
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      expect(ratio).toBeGreaterThan(7);
      const m = lum(colorTokens[theme]["text-muted"]);
      const ratioMuted = (Math.max(m, b) + 0.05) / (Math.min(m, b) + 0.05);
      expect(ratioMuted).toBeGreaterThan(4.5);
    }
    expect(rgb("light", "accent", 0.5)).toBe("rgba(99, 91, 255, 0.5)");
  });
});
