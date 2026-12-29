import { existsSync } from 'node:fs';
import type { ExpoConfig } from 'expo/config';

// D-118, D-119: the EAS project ID (from `eas init`; an identifier, not a secret) switches on
// updates and push. It is fixed here so a build and a later `eas update` always get the same
// fingerprint. EAS_PROJECT_ID overrides it; set it to an empty value to switch both off.
const projectId = process.env.EAS_PROJECT_ID ?? '498bb973-a8a3-4555-b781-f172459ba304';
// D-119: the path of google-services.json (FCM), an EAS file variable. The file is never committed.
// On the owner's PC the same file sits in the repository root (gitignored). Using it there keeps the
// fingerprint of `eas build` and `eas update` equal to the one EAS calculates (it hashes the contents).
const localGoogleServices = '../../google-services.json';
const googleServicesFile =
  process.env.GOOGLE_SERVICES_JSON ?? (existsSync(localGoogleServices) ? localGoogleServices : undefined);

const config: ExpoConfig = {
  name: 'Pulikkal Motor',
  slug: 'pulikkal-motor',
  version: '0.1.1',
  scheme: 'pulikkal',
  orientation: 'portrait',
  icon: './assets/logo.png',
  userInterfaceStyle: 'light',
  android: {
    package: 'in.pulikkalmotor.erp',
    adaptiveIcon: {
      foregroundImage: './assets/logo.png',
      backgroundColor: '#111318',
    },
    predictiveBackGestureEnabled: false,
    ...(googleServicesFile ? { googleServicesFile } : {}),
  },
  ...(projectId
    ? {
        // Native code decides which updates a build may load; JavaScript-only changes go over the air.
        runtimeVersion: { policy: 'fingerprint' as const },
        updates: {
          url: `https://u.expo.dev/${projectId}`,
          // The app checks by itself (src/lib/app-update.ts): on launch and on return to the foreground.
          checkAutomatically: 'ON_ERROR_RECOVERY' as const,
        },
        extra: { eas: { projectId } },
      }
    : { updates: { enabled: false } }),
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-font',
    '@react-native-community/datetimepicker',
    'expo-sharing',
    '@react-native-google-signin/google-signin',
    ['expo-notifications', { color: '#D91E2A' }],
  ],
  experiments: {
    typedRoutes: false,
  },
};

export default config;
