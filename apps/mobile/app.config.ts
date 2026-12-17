import type { ConfigContext, ExpoConfig } from "expo/config";

/**
 * app.json holds the app's settings; this adds the EAS project id from the
 * environment (EAS_PROJECT_ID) so it doesn't have to be committed.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const projectId = process.env.EAS_PROJECT_ID;
  return {
    ...(config as ExpoConfig),
    ...(projectId ? { extra: { ...config.extra, eas: { projectId } }, owner: process.env.EAS_OWNER || config.owner } : {}),
  };
};
