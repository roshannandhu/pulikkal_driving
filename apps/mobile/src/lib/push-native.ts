/**
 * Lazy wrapper around `expo-notifications` (D-119, D-127).
 * The WebView shell handles native Android channels, permission prompts, Expo push token fetching,
 * SecureStore state, and notification tap listeners; `apps/web` sends `EP-PUSH-01` / `EP-PUSH-02`
 * using its authenticated API client.
 */
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import {
  isPushOn,
  parsePushChoice,
  PUSH_CHANNELS,
  pushPermissionOf,
  shouldAskForPush,
  type PushChoice,
  type PushPermission,
} from './push';

const ASKED_KEY = 'pm.pushAsked';
const TOKEN_KEY = 'pm.pushToken';

/** Null when the build has no EAS_PROJECT_ID (app.config.ts) or in mock mode: push is off. */
export const PUSH_PROJECT_ID: string | null =
  process.env.EXPO_PUBLIC_API_MODE === 'mock'
    ? null
    : ((Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ??
      null);

type Notifications = typeof import('expo-notifications');

async function ensureChannels(N: Notifications): Promise<void> {
  for (const channel of PUSH_CHANNELS) {
    await N.setNotificationChannelAsync(channel.id, {
      name: channel.name,
      importance: N.AndroidImportance.DEFAULT,
    });
  }
}

export function getDeviceLabel(): string | null {
  const label = Constants.deviceName?.trim().slice(0, 60);
  return label && label.length > 0 ? label : null;
}

export async function readPushChoice(): Promise<PushChoice> {
  return parsePushChoice(await SecureStore.getItemAsync(ASKED_KEY).catch(() => null));
}

export async function savePushChoice(choice: 'on' | 'off'): Promise<void> {
  await SecureStore.setItemAsync(ASKED_KEY, choice).catch(() => {});
}

export async function readStoredPushToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY).catch(() => null);
}

export async function saveStoredPushToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(TOKEN_KEY, token).catch(() => {});
}

export async function clearStoredPushToken(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => {});
}

export async function getPushPermission(): Promise<PushPermission> {
  const N = await import('expo-notifications');
  return pushPermissionOf(await N.getPermissionsAsync());
}

export interface NativePushStatus {
  configured: boolean;
  choice: PushChoice;
  permission: PushPermission;
  isOn: boolean;
  shouldPrompt: boolean;
  deviceLabel: string | null;
}

export async function getNativePushStatus(): Promise<NativePushStatus> {
  if (!PUSH_PROJECT_ID) {
    return {
      configured: false,
      choice: null,
      permission: 'blocked',
      isOn: false,
      shouldPrompt: false,
      deviceLabel: getDeviceLabel(),
    };
  }
  const choice = await readPushChoice();
  const permission = await getPushPermission().catch((): PushPermission => 'askable');
  return {
    configured: true,
    choice,
    permission,
    isOn: isPushOn(choice, permission),
    shouldPrompt: shouldAskForPush(true, choice),
    deviceLabel: getDeviceLabel(),
  };
}

export async function requestAndroidPushToken(): Promise<{
  permission: PushPermission;
  token: string | null;
  deviceLabel: string | null;
}> {
  if (!PUSH_PROJECT_ID) {
    return { permission: 'blocked', token: null, deviceLabel: getDeviceLabel() };
  }
  const N = await import('expo-notifications');
  await ensureChannels(N);
  let status = await N.getPermissionsAsync();
  if (!status.granted && status.canAskAgain) {
    status = await N.requestPermissionsAsync();
  }
  const permission = pushPermissionOf(status);
  if (permission !== 'granted') {
    return { permission, token: null, deviceLabel: getDeviceLabel() };
  }
  const token = (await N.getExpoPushTokenAsync({ projectId: PUSH_PROJECT_ID })).data;
  return { permission, token, deviceLabel: getDeviceLabel() };
}

let lastHandledNotificationId: string | null = null;

/**
 * Starts listening for taps on notifications, including the tap that cold-started the app.
 */
export async function listenForPushTaps(onTap: (data: unknown) => void): Promise<() => void> {
  if (!PUSH_PROJECT_ID) return () => {};
  const N = await import('expo-notifications');
  N.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  const deliver = (response: import('expo-notifications').NotificationResponse | null) => {
    if (!response) return;
    const id = response.notification.request.identifier;
    if (id === lastHandledNotificationId) return;
    lastHandledNotificationId = id;
    onTap(response.notification.request.content.data ?? null);
    if (typeof N.clearLastNotificationResponse === 'function') {
      try {
        N.clearLastNotificationResponse();
      } catch {
        // Best-effort clear so remounts cannot replay the cold-start tap.
      }
    }
  };
  const sub = N.addNotificationResponseReceivedListener(deliver);
  deliver(N.getLastNotificationResponse());
  return () => sub.remove();
}
