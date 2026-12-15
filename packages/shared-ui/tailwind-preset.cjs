/**
 * Tailwind (v3, used by NativeWind) preset with LIFEOS tokens.
 * Colours resolve to CSS variables that the mobile ThemeProvider sets with
 * NativeWind's vars(), so light/dark switch without re-rendering classes.
 */
const names = [
  "bg", "surface", "surface-2", "border", "text", "text-muted", "text-subtle",
  "accent", "accent-2", "accent-fg", "success", "warning", "danger",
  "habits", "activity", "sleep", "nutrition", "water", "mental", "personal",
];

/** @type {import('tailwindcss').Config} */
module.exports = {
  theme: {
    extend: {
      colors: Object.fromEntries(names.map((n) => [n, `rgb(var(--lo-${n}) / <alpha-value>)`])),
      borderRadius: { sm: "8px", md: "12px", lg: "16px", xl: "20px", "2xl": "28px" },
      fontSize: {
        caption: ["12px", { lineHeight: "16px" }],
        body: ["15px", { lineHeight: "22px" }],
        "body-lg": ["17px", { lineHeight: "26px" }],
        title: ["20px", { lineHeight: "28px" }],
        headline: ["28px", { lineHeight: "34px" }],
        display: ["44px", { lineHeight: "48px" }],
      },
    },
  },
};
