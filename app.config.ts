import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Adds what can't live in app.json. Firebase's google-services.json stays out
 * of git: EAS builds get it from the GOOGLE_SERVICES_JSON file variable, and a
 * local build reads ./google-services.json.
 */
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: config.name ?? 'JobLens',
  slug: config.slug ?? 'joblens-app',
  android: {
    ...config.android,
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? './google-services.json',
  },
});
