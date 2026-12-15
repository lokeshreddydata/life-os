/**
 * LIFEOS design tokens: the single source of truth for colour, radius,
 * spacing and type on web (Tailwind v4, via tokens.css) and mobile
 * (NativeWind, via tailwind-preset.cjs + the vars() theme provider).
 *
 * Colours are stored as "R G B" triplets so both platforms can apply alpha.
 */

export type ThemeName = "light" | "dark";

export const colorTokens = {
  light: {
    bg: "247 247 245", // app background: warm off-white
    surface: "255 255 255", // cards
    "surface-2": "241 241 238", // inset / hover
    border: "228 228 224",
    text: "23 23 26",
    "text-muted": "107 107 115",
    "text-subtle": "150 150 158",
    accent: "99 91 255", // LIFEOS violet
    "accent-2": "56 189 248", // gradient partner (sky)
    "accent-fg": "255 255 255",
    success: "22 163 74",
    warning: "217 119 6",
    danger: "220 38 38",
    // Category colours (used by charts and score rings)
    habits: "99 91 255",
    activity: "234 88 12",
    sleep: "79 70 229",
    nutrition: "13 148 136",
    water: "14 165 233",
    mental: "219 39 119",
    personal: "202 138 4",
  },
  dark: {
    bg: "10 10 12",
    surface: "22 22 26",
    "surface-2": "30 30 36",
    border: "42 42 50",
    text: "244 244 246",
    "text-muted": "160 160 171",
    "text-subtle": "113 113 122",
    accent: "139 133 255",
    "accent-2": "56 189 248",
    "accent-fg": "12 12 16",
    success: "74 222 128",
    warning: "251 191 36",
    danger: "248 113 113",
    habits: "139 133 255",
    activity: "251 146 60",
    sleep: "129 140 248",
    nutrition: "45 212 191",
    water: "56 189 248",
    mental: "244 114 182",
    personal: "250 204 21",
  },
} as const satisfies Record<ThemeName, Record<string, string>>;

export type ColorToken = keyof (typeof colorTokens)["light"];
export const COLOR_TOKEN_NAMES = Object.keys(colorTokens.light) as ColorToken[];

export const radii = { sm: 8, md: 12, lg: 16, xl: 20, "2xl": 28, full: 9999 } as const;

export const spacing = { 0: 0, 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48, 16: 64 } as const;

/** Type scale: [fontSize px, lineHeight px, letterSpacing em] */
export const typeScale = {
  caption: [12, 16, 0.01],
  body: [15, 22, 0],
  "body-lg": [17, 26, -0.005],
  title: [20, 28, -0.01],
  headline: [28, 34, -0.02],
  display: [44, 48, -0.03],
} as const;

export const fontFamily = {
  sans: "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
} as const;

/** Resolve a token to a CSS colour string, e.g. for charts. */
export function rgb(theme: ThemeName, token: ColorToken, alpha = 1): string {
  const [r, g, b] = colorTokens[theme][token].split(" ");
  return alpha === 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Category → colour token, shared by score breakdowns and charts. */
export const scoreCategoryColor = {
  habits: "habits",
  activity: "activity",
  sleep: "sleep",
  nutrition: "nutrition",
  mental: "mental",
  personal: "personal",
} as const satisfies Record<string, ColorToken>;
