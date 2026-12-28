/**
 * Lazy wrapper around `expo-updates` (D-118). The module is loaded only inside a real check or the
 * restart, so mock mode and tests never need it (same pattern as google-signin.ts).
 */
import Constants from 'expo-constants';
import { useSyncExternalStore } from 'react';
import { createUpdateChecker } from './app-update';

/** Updates run only in a release build that was made with EAS_PROJECT_ID (app.config.ts). */
export const UPDATES_ON =
  !__DEV__ &&
  process.env.EXPO_PUBLIC_API_MODE !== 'mock' &&
  Boolean((Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId);

export const updateChecker = createUpdateChecker({
  isEnabled: async () => UPDATES_ON && (await import('expo-updates')).isEnabled,
  check: async () => (await (await import('expo-updates')).checkForUpdateAsync()).isAvailable,
  fetch: async () => (await (await import('expo-updates')).fetchUpdateAsync()).isNew,
});

export function useUpdateState() {
  return useSyncExternalStore(updateChecker.subscribe, updateChecker.getState);
}

/** The "Restart" button: the only place the app reloads into a downloaded update. */
export async function restartForUpdate(): Promise<void> {
  const Updates = await import('expo-updates');
  await Updates.reloadAsync();
}
