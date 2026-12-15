// Metro config: Expo's defaults already understand pnpm/yarn monorepos.
// NativeWind compiles global.css (Tailwind) into native styles.
const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const config = getDefaultConfig(__dirname);
module.exports = withNativeWind(config, { input: "./global.css" });
