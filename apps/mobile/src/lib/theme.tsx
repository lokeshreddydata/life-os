import { createContext, useContext, type ReactNode } from "react";
import { useColorScheme, View } from "react-native";
import { vars } from "nativewind";
import { COLOR_TOKEN_NAMES, colorTokens, rgb, type ColorToken, type ThemeName } from "@lifeos/shared-ui";

const themeVars = {
  light: vars(Object.fromEntries(COLOR_TOKEN_NAMES.map((n) => [`--lo-${n}`, colorTokens.light[n]]))),
  dark: vars(Object.fromEntries(COLOR_TOKEN_NAMES.map((n) => [`--lo-${n}`, colorTokens.dark[n]]))),
};

const ThemeContext = createContext<ThemeName>("light");

/** Applies LIFEOS design tokens as CSS variables (NativeWind) for the device theme. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme: ThemeName = useColorScheme() === "dark" ? "dark" : "light";
  return (
    <ThemeContext.Provider value={theme}>
      <View style={[{ flex: 1 }, themeVars[theme]]}>{children}</View>
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const theme = useContext(ThemeContext);
  return { theme, color: (token: ColorToken, alpha = 1) => rgb(theme, token, alpha) };
}
