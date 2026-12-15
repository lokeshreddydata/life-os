import { COLOR_TOKEN_NAMES, colorTokens, radii } from "./tokens";

/** Builds tokens.css (CSS custom properties for both themes). */
export function buildTokensCss(): string {
  const block = (theme: "light" | "dark") =>
    COLOR_TOKEN_NAMES.map((n) => `  --lo-${n}: ${colorTokens[theme][n]};`).join("\n");
  const radius = Object.entries(radii)
    .map(([k, v]) => `  --lo-radius-${k}: ${v}px;`)
    .join("\n");
  return `/* Generated from packages/shared-ui/src/tokens.ts by \`pnpm --filter @lifeos/shared-ui build:css\`. Do not edit. */
:root {
${block("light")}
${radius}
  color-scheme: light;
}

:root.dark,
[data-theme="dark"] {
${block("dark")}
  color-scheme: dark;
}

@media (prefers-color-scheme: dark) {
  :root:not(.light):not([data-theme="light"]) {
${block("dark").replace(/^ {2}/gm, "    ")}
    color-scheme: dark;
  }
}
`;
}
