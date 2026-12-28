/**
 * Lazy wrapper around `expo-notifications` (D-119). The module is loaded only inside these functions,
 * and none of them runs without a project ID, so mock mode and tests never need it
 * (same pattern as google-signin.ts).
 */
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { api } from '../api';
import {
  isPushOn,
  parsePushChoice,
  PUSH_CHANNELS,
  pushPermissionOf,
  type PushChoice,
  type PushPermission,
} from './push';

const ASKED_KEY = 'pm.pushAsked';
// The token this phone last sent with EP-PUSH-01, so sign-out can remove it without the network.
const TOKEN_KEY = 'pm.pushToken';

/** Null when the build has no EAS_PROJECT_ID (app.config.ts) or in mock mode: push is off, nothing is asked. */
export const PUSH_PROJECT_ID: string | null =
  process.env.EXPO_PUBLIC_API_MODE === 'mock'
    ? null
    : ((Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ?? null);

export async function readPushChoice(): Promise<PushChoice> {
  return parsePushChoice(await SecureStore.getItemAsync(ASKED_KEY).catch(() => null));
}

// The More row of every role reads the state once; this tells it to read again (D-119).
const changeListeners = new Set<() => void>();

export function onPushChange(listener: () => void): () => void {
  changeListeners.add(listener);
  return () => {
    changeListeners.delete(listener);
  };
}

export async function savePushChoice(choice: 'on' | 'off'): Promise<void> {
  await SecureStore.setItemAsync(ASKED_KEY, choice).catch(() => {});
  for (const listener of changeListeners) listener();
}

type Notifications = typeof import('expo-notifications');

// Android 13 shows its permission question only after a channel exists.
async function ensureChannels(N: Notifications): Promise<void> {
  for (const channel of PUSH_CHANNELS) {
    await N.setNotificationChannelAsync(channel.id, {
      name: channel.name,
      importance: N.AndroidImportance.DEFAULT,
    });
  }
}

export async function getPushPermission(): Promise<PushPermission> {
  const N = await import('expo-notifications');
  return pushPermissionOf(await N.getPermissionsAsync());
}

/** MOB-MORE "Notifications": On or Off. Off when the build has no project ID. */
export async function readPushOn(): Promise<boolean> {
  if (!PUSH_PROJECT_ID) return false;
  try {
    return isPushOn(await readPushChoice(), await getPushPermission());
  } catch {
    return false;
  }
}

/** Gets this phone's Expo push token and sends it (EP-PUSH-01 is an upsert). Throws when either fails. */
async function sendPushToken(N: Notifications): Promise<void> {
  if (!PUSH_PROJECT_ID) return;
  await ensureChannels(N);
  const token = (await N.getExpoPushTokenAsync({ projectId: PUSH_PROJECT_ID })).data;
  const label = Constants.deviceName?.trim().slice(0, 60);
  await api.epPush01(label ? { token, device_label: label } : { token });
  await SecureStore.setItemAsync(TOKEN_KEY, token).catch(() => {});
}

/**
 * "Turn on": asks the Android permission (13+), then sends the token and remembers the choice.
 * Returns the permission; throws when the token could not be got or sent.
 */
export async function turnOnPush(): Promise<PushPermission> {
  if (!PUSH_PROJECT_ID) return 'blocked';
  const N = await import('expo-notifications');
  await ensureChannels(N);
  let status = await N.getPermissionsAsync();
  if (!status.granted && status.canAskAgain) status = await N.requestPermissionsAsync();
  const permission = pushPermissionOf(status);
  if (permission === 'granted') {
    await sendPushToken(N);
    await savePushChoice('on');
  }
  return permission;
}

/** On each start while signed in and allowed, the token is sent again. A failure is silent. */
export async function resendPushToken(): Promise<void> {
  if (!PUSH_PROJECT_ID) return;
  try {
    const N = await import('expo-notifications');
    if (!isPushOn(await readPushChoice(), pushPermissionOf(await N.getPermissionsAsync()))) return;
    await sendPushToken(N);
  } catch {
    // The next start sends it again.
  }
}

/** Before EP-AUTH-03: remove this phone's token (EP-PUSH-02). A failure never blocks sign-out. */
export async function removePushToken(): Promise<void> {
  if (!PUSH_PROJECT_ID) return;
  try {
    const token = await SecureStore.getItemAsync(TOKEN_KEY);
    if (!token) return;
    await api.epPush02({ token });
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  } catch {
    // Offline or refused: the server drops the token when Expo reports the phone as not registered.
  }
}

/**
 * Starts listening for taps on notifications, including the tap that opened the app. `onTap` gets the
 * push data; push.ts decides what to do with it. Returns the function that stops listening.
 */
export async function listenForPushTaps(onTap: (data: unknown) => void): Promise<() => void> {
  if (!PUSH_PROJECT_ID) return () => {};
  const N = await import('expo-notifications');
  // With the app open, a push is still shown as a notification.
  N.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  let lastId: string | null = null;
  const deliver = (response: import('expo-notifications').NotificationResponse | null) => {
    if (!response) return;
    const id = response.notification.request.identifier;
    if (id === lastId) return;
    lastId = id;
    onTap(response.notification.request.content.data ?? null);
  };
  const sub = N.addNotificationResponseReceivedListener(deliver);
  deliver(N.getLastNotificationResponse());
  return () => sub.remove();
}
