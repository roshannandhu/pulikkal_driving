/**
 * Typed bridge between `apps/web` and the Expo React Native WebView shell (`apps/mobile`, D-127).
 * Mirrors `desktop.ts`: outside the Android APK, `isAndroidApp()` is false and every function is a safe no-op.
 *
 * Security invariants:
 * - The 30-day Android Bearer token is never embedded in `injectedJavaScriptBeforeContentLoaded` and
 *   never written to localStorage, sessionStorage, or cookies.
 * - On app boot (`hydrateAndroidBridge`), `apps/web` pulls the session token into closure memory via
 *   an origin-checked `get_bootstrap` RPC over `ReactNativeWebView.postMessage`.
 * - On logout or any 401 UNAUTHENTICATED (including `/api/me`), `clearAndroidToken()` wipes both
 *   closure memory and native SecureStore.
 */

export type AndroidUpdateState = 'idle' | 'checking' | 'latest' | 'ready' | 'failed';
export type AndroidPushChoice = 'on' | 'off' | null;
export type AndroidPushPermission = 'granted' | 'askable' | 'blocked';

export interface AndroidPushStatus {
  configured: boolean;
  choice: AndroidPushChoice;
  permission: AndroidPushPermission;
  isOn: boolean;
  shouldPrompt: boolean;
  deviceLabel: string | null;
}

export interface AndroidPushTokenResult {
  permission: AndroidPushPermission;
  token: string | null;
  deviceLabel: string | null;
}

export interface AndroidGoogleSignInResult {
  status: 'success' | 'cancelled' | 'error';
  idToken?: string;
  message?: string;
}

export interface AndroidUpdateInfo {
  enabled: boolean;
  version: string;
  state: AndroidUpdateState;
}

export interface AndroidSessionInfo {
  status: 'signed_in' | 'signed_out';
  role: string | null;
  branchSlug: string | null;
  branchSlugs: string[];
  selectedBranchSlug?: string | null;
}

export interface AndroidShellGlobals {
  version: string;
  initialToken?: string | null;
  pushConfigured?: boolean;
  updatesEnabled?: boolean;
}

interface NativeBootstrapPayload {
  token?: string | null;
  version?: string;
  pushConfigured?: boolean;
  updatesEnabled?: boolean;
}

interface NativeInboundResponse {
  kind: 'response';
  id: string;
  ok: boolean;
  result?: unknown;
  error?: string;
}

interface NativeInboundEvent {
  kind: 'event';
  event:
    | 'hardware_back'
    | 'app_foreground'
    | 'navigate'
    | 'update_state'
    | 'push_state_changed'
    | 'keyboard_visibility';
  payload?: unknown;
}

type NativeInboundMessage = NativeInboundResponse | NativeInboundEvent;

interface WindowWithAndroid extends Window {
  __PULIKKAL_ANDROID__?: AndroidShellGlobals;
  ReactNativeWebView?: {
    postMessage: (data: string) => void;
  };
  __pulikkalAndroidReceive?: (message: NativeInboundMessage) => void;
}

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout> | null;
}

const DEFAULT_TIMEOUT_MS = 20_000;
const BOOTSTRAP_TIMEOUT_MS = 3_000;
const GOOGLE_TIMEOUT_MS = 120_000;

let memoryToken: string | null = null;
let hydratedFromGlobal = false;
let shellVersion = '';
let shellPushConfigured = false;
let shellUpdatesEnabled = false;
let reqCounter = 0;

const pending = new Map<string, PendingRequest>();
const tokenClearedListeners = new Set<() => void>();

type EventName = NativeInboundEvent['event'];
type EventListener = (payload: unknown) => void;
const eventListeners = new Map<EventName, Set<EventListener>>();

function getWin(): WindowWithAndroid | null {
  if (typeof window === 'undefined') return null;
  return window as WindowWithAndroid;
}

function hasAndroidUserAgent(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /PulikkalAndroid\//.test(navigator.userAgent ?? '');
}

function readVersionFromUserAgent(): string {
  if (typeof navigator === 'undefined') return '';
  const match = /PulikkalAndroid\/([0-9A-Za-z._-]+)/.exec(navigator.userAgent ?? '');
  return match?.[1] ?? '';
}

function hydrateFromGlobalIfPresent(): void {
  if (hydratedFromGlobal) return;
  const win = getWin();
  const shell = win?.__PULIKKAL_ANDROID__;
  if (!shell) return;
  hydratedFromGlobal = true;
  if (typeof shell.version === 'string' && shell.version.length > 0) {
    shellVersion = shell.version;
  }
  if (typeof shell.pushConfigured === 'boolean') {
    shellPushConfigured = shell.pushConfigured;
  }
  if (typeof shell.updatesEnabled === 'boolean') {
    shellUpdatesEnabled = shell.updatesEnabled;
  }
  if (typeof shell.initialToken === 'string' && shell.initialToken.length > 0) {
    memoryToken = shell.initialToken;
  }
  if ('initialToken' in shell) {
    try {
      delete shell.initialToken;
    } catch {
      shell.initialToken = undefined;
    }
  }
}

function ensureReceiverInstalled(): void {
  const win = getWin();
  if (!win || win.__pulikkalAndroidReceive) return;
  win.__pulikkalAndroidReceive = (message: NativeInboundMessage) => {
    if (!message || typeof message !== 'object') return;
    if (message.kind === 'response') {
      const entry = pending.get(message.id);
      if (!entry) return;
      pending.delete(message.id);
      if (entry.timer !== null) clearTimeout(entry.timer);
      if (message.ok) {
        entry.resolve(message.result);
      } else {
        entry.reject(new Error(message.error || 'Android bridge call failed.'));
      }
      return;
    }
    if (message.kind === 'event') {
      const set = eventListeners.get(message.event);
      if (!set) return;
      for (const listener of set) {
        try {
          listener(message.payload);
        } catch {
          // Isolate listener errors so other bridge listeners still run.
        }
      }
    }
  };
}

/**
 * True when running inside the Pulikkal Motor Android WebView APK (D-127).
 * Checks both `window.__PULIKKAL_ANDROID__` and synchronous document-start native signals
 * (`ReactNativeWebView` + `PulikkalAndroid/` UA) so an `onPageStarted` JS injection race can never miss detection.
 */
export function isAndroidApp(): boolean {
  const win = getWin();
  if (!win) return false;
  const detected =
    Boolean(win.__PULIKKAL_ANDROID__) ||
    (typeof win.ReactNativeWebView?.postMessage === 'function' && hasAndroidUserAgent());
  if (!detected) return false;
  hydrateFromGlobalIfPresent();
  ensureReceiverInstalled();
  return true;
}

/**
 * Called once during `main.tsx` bootstrap before React mounts.
 * Pulls the stored session token and shell flags via origin-checked `get_bootstrap` RPC
 * (eliminating token embedding in `injectedJavaScriptBeforeContentLoaded` and immune to `onPageStarted` races).
 */
export async function hydrateAndroidBridge(): Promise<void> {
  if (!isAndroidApp()) return;
  try {
    const res = await invokeNative<NativeBootstrapPayload>(
      'get_bootstrap',
      undefined,
      BOOTSTRAP_TIMEOUT_MS,
    );
    if (res && typeof res === 'object') {
      if (typeof res.token === 'string' && res.token.length > 0) {
        memoryToken = res.token;
      } else if (res.token === null) {
        memoryToken = null;
      }
      if (typeof res.version === 'string' && res.version.length > 0) {
        shellVersion = res.version;
      }
      if (typeof res.pushConfigured === 'boolean') {
        shellPushConfigured = res.pushConfigured;
      }
      if (typeof res.updatesEnabled === 'boolean') {
        shellUpdatesEnabled = res.updatesEnabled;
      }
    }
  } catch {
    // Graceful fallback to injected non-secret shell flags in unit/E2E mocks without `get_bootstrap`.
  }
}

export function getAndroidVersion(): string {
  if (shellVersion) return shellVersion;
  const win = getWin();
  return win?.__PULIKKAL_ANDROID__?.version || readVersionFromUserAgent();
}

export function isAndroidPushConfigured(): boolean {
  if (shellPushConfigured) return true;
  return Boolean(getWin()?.__PULIKKAL_ANDROID__?.pushConfigured);
}

export function isAndroidUpdatesEnabled(): boolean {
  if (shellUpdatesEnabled) return true;
  return Boolean(getWin()?.__PULIKKAL_ANDROID__?.updatesEnabled);
}

export function getAndroidToken(): string | null {
  if (!isAndroidApp()) return null;
  hydrateFromGlobalIfPresent();
  return memoryToken;
}

function postRaw(msg: Record<string, unknown>): boolean {
  const bridge = getWin()?.ReactNativeWebView;
  if (!bridge || typeof bridge.postMessage !== 'function') return false;
  bridge.postMessage(JSON.stringify(msg));
  return true;
}

function invokeNative<T>(
  type: string,
  payload?: Record<string, unknown>,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<T> {
  if (!isAndroidApp()) {
    return Promise.reject(new Error('Not running inside the Android app.'));
  }
  ensureReceiverInstalled();
  const id = `and-${Date.now()}-${++reqCounter}`;
  return new Promise<T>((resolve, reject) => {
    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            pending.delete(id);
            reject(new Error(`Android bridge request "${type}" timed out.`));
          }, timeoutMs)
        : null;
    pending.set(id, {
      resolve: resolve as (v: unknown) => void,
      reject,
      timer,
    });
    const sent = postRaw({ id, type, payload });
    if (!sent) {
      if (timer !== null) clearTimeout(timer);
      pending.delete(id);
      reject(new Error('Android WebView message channel is unavailable.'));
    }
  });
}

export function onAndroidEvent(event: EventName, listener: EventListener): () => void {
  ensureReceiverInstalled();
  let set = eventListeners.get(event);
  if (!set) {
    set = new Set();
    eventListeners.set(event, set);
  }
  set.add(listener);
  return () => {
    set?.delete(listener);
  };
}

export function onAndroidTokenCleared(listener: () => void): () => void {
  tokenClearedListeners.add(listener);
  return () => {
    tokenClearedListeners.delete(listener);
  };
}

export async function setAndroidToken(token: string): Promise<void> {
  memoryToken = token;
  hydratedFromGlobal = true;
  if (!isAndroidApp()) return;
  try {
    await invokeNative('set_token', { token });
  } catch {
    // Token stays in closure memory for the active session even if SecureStore fails.
  }
}

export async function clearAndroidToken(): Promise<void> {
  memoryToken = null;
  hydratedFromGlobal = true;
  for (const listener of tokenClearedListeners) {
    try {
      listener();
    } catch {
      // Ignore listener failures during sign-out cleanup.
    }
  }
  if (!isAndroidApp()) return;
  try {
    await invokeNative('clear_token');
  } catch {
    // Ignore native cleanup failure during sign-out.
  }
}

export async function androidGoogleSignIn(): Promise<AndroidGoogleSignInResult> {
  return invokeNative<AndroidGoogleSignInResult>('google_sign_in', undefined, GOOGLE_TIMEOUT_MS);
}

export function androidNotifyBackResult(result: 'handled' | 'confirm_exit'): void {
  if (!isAndroidApp()) return;
  postRaw({ type: 'back_result', payload: { result } });
}

export function androidNotifySession(info: AndroidSessionInfo): void {
  if (!isAndroidApp()) return;
  postRaw({ type: 'session_state', payload: info as unknown as Record<string, unknown> });
}

/**
 * Tells the app shell that the first screen is drawn, so that it can take its start-up cover away without
 * waiting for every image and font (D-130). A shell that does not know the message ignores it (APK 0.2.0).
 */
export function androidNotifyReady(): void {
  if (!isAndroidApp()) return;
  postRaw({ type: 'web_ready' });
}

export async function androidGetPushStatus(): Promise<AndroidPushStatus> {
  return invokeNative<AndroidPushStatus>('push_status');
}

export async function androidRequestPushToken(): Promise<AndroidPushTokenResult> {
  return invokeNative<AndroidPushTokenResult>('push_request_token', undefined, GOOGLE_TIMEOUT_MS);
}

export async function androidSavePushState(payload: {
  choice: 'on' | 'off';
  token?: string | null;
}): Promise<void> {
  await invokeNative('push_save_state', payload);
}

export async function androidGetStoredPushToken(): Promise<string | null> {
  if (!isAndroidApp()) return null;
  try {
    const res = await invokeNative<{ token: string | null }>('push_get_stored_token');
    return typeof res?.token === 'string' && res.token.length > 0 ? res.token : null;
  } catch {
    return null;
  }
}

export async function androidClearStoredPushToken(): Promise<void> {
  if (!isAndroidApp()) return;
  try {
    await invokeNative('push_clear_stored_token');
  } catch {
    // Best-effort cleanup on sign-out.
  }
}

export async function androidOpenNotificationSettings(): Promise<void> {
  await invokeNative('open_notification_settings');
}

export async function androidGetUpdateInfo(): Promise<AndroidUpdateInfo> {
  return invokeNative<AndroidUpdateInfo>('update_info');
}

export async function androidCheckForUpdate(): Promise<AndroidUpdateInfo> {
  return invokeNative<AndroidUpdateInfo>('update_check', undefined, 30_000);
}

export async function androidRestartForUpdate(): Promise<void> {
  await invokeNative('update_restart');
}

export async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      const comma = raw.indexOf(',');
      resolve(comma >= 0 ? raw.slice(comma + 1) : raw);
    };
    reader.onerror = () => reject(reader.error ?? new Error('Could not read file bytes.'));
    reader.readAsDataURL(blob);
  });
}

export async function androidShareFile(args: {
  fileName: string;
  mimeType: string;
  base64: string;
  title?: string;
}): Promise<void> {
  // No arbitrary timeout: Android's interactive Share sheet stays open while the user picks a contact.
  await invokeNative('share_file', args as Record<string, unknown>, 0);
}

const SHARE_MIME_BY_EXT: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.csv': 'text/csv',
  '.vcf': 'text/vcard',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

export function inferShareMimeType(fileName: string, blobType: string): string {
  const normalized = blobType.split(';')[0]?.trim().toLowerCase() ?? '';
  if (normalized && normalized !== 'application/octet-stream') {
    return normalized;
  }
  const dot = fileName.lastIndexOf('.');
  if (dot >= 0) {
    const ext = fileName.slice(dot).toLowerCase();
    if (ext in SHARE_MIME_BY_EXT) return SHARE_MIME_BY_EXT[ext]!;
  }
  return normalized || 'application/octet-stream';
}

export async function androidShareBlob(
  fileName: string,
  blob: Blob,
  opts?: { title?: string },
): Promise<void> {
  const base64 = await blobToBase64(blob);
  await androidShareFile({
    fileName,
    mimeType: inferShareMimeType(fileName, blob.type),
    base64,
    title: opts?.title,
  });
}

export async function androidPrintPdfBlob(fileName: string, blob: Blob): Promise<void> {
  const base64 = await blobToBase64(blob);
  await invokeNative('print_pdf', { fileName, base64 }, 0);
}

export async function androidPrintHtml(html: string): Promise<void> {
  await invokeNative('print_html', { html }, 0);
}

/** Test-only helper to clear module state between unit test cases. */
export function resetAndroidBridgeForTests(): void {
  memoryToken = null;
  hydratedFromGlobal = false;
  shellVersion = '';
  shellPushConfigured = false;
  shellUpdatesEnabled = false;
  for (const [, req] of pending) {
    if (req.timer !== null) clearTimeout(req.timer);
  }
  pending.clear();
  eventListeners.clear();
  tokenClearedListeners.clear();
  const win = getWin();
  if (win) {
    delete win.__pulikkalAndroidReceive;
  }
}
