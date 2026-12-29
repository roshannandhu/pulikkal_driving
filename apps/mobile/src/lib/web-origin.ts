import { normalizeMobileApiBaseUrl } from './api-url';

export const DEFAULT_STAGING_ORIGIN = 'https://pulikkal-erp-staging.pulikkalmotors-458.workers.dev';
export const DEFAULT_LOCAL_MOCK_ORIGIN = 'http://10.0.2.2:5173';

export interface AppOriginEnv {
  webUrl?: string | null;
  apiBaseUrl?: string | null;
  apiMode?: string | null;
  /** True only in development / local mock runs; release builds require https:. */
  allowHttp?: boolean;
}

/**
 * Extracts `scheme://host[:port]` from an HTTP(S) URL. Returns null for any other scheme or invalid URL.
 */
export function originOf(raw: string | null | undefined, allowHttp = true): string | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'https:') return parsed.origin;
    if (allowHttp && parsed.protocol === 'http:') return parsed.origin;
    return null;
  } catch {
    return null;
  }
}

/**
 * Resolves the single allowed origin loaded by the Android WebView shell (D-127).
 * Priority: explicit EXPO_PUBLIC_WEB_URL -> origin of EXPO_PUBLIC_API_BASE_URL -> local emulator (mock) or staging.
 * Release builds (`allowHttp === false`) refuse cleartext `http://` origins.
 */
export function resolveAppOrigin(env: AppOriginEnv): string {
  const allowHttp = env.allowHttp ?? env.apiMode === 'mock';

  const fromWeb = originOf(env.webUrl, allowHttp);
  if (fromWeb) return fromWeb;

  const normalizedApi = normalizeMobileApiBaseUrl(env.apiBaseUrl);
  const fromApi = originOf(normalizedApi, allowHttp);
  if (fromApi) return fromApi;

  if (env.apiMode === 'mock') {
    return DEFAULT_LOCAL_MOCK_ORIGIN;
  }
  return DEFAULT_STAGING_ORIGIN;
}

/**
 * Security boundary: only messages sent from our exact app origin may invoke native bridge commands.
 */
export function isAllowedBridgeOrigin(
  senderUrl: string | null | undefined,
  appOrigin: string,
): boolean {
  const expected = originOf(appOrigin, true);
  if (!expected) return false;
  const actual = originOf(senderUrl, true);
  return actual !== null && actual === expected;
}

/** True when a URL targets our app's `/api/*` subresource path (not the main HTML page). */
export function isApiSubresourceUrl(rawUrl: string | null | undefined, appOrigin: string): boolean {
  if (!isAllowedBridgeOrigin(rawUrl, appOrigin) || !rawUrl) return false;
  try {
    return new URL(rawUrl).pathname.startsWith('/api/');
  } catch {
    return false;
  }
}

export type NavigationDecision = 'allow' | 'external' | 'block';

const SAFE_EXTERNAL_SCHEMES = new Set(['https:', 'http:', 'tel:', 'mailto:']);

/**
 * Decides what the WebView's `onShouldStartLoadWithRequest` does for every navigation (D-127):
 * - `'allow'`: our exact app origin, or `about:blank`.
 * - `'external'`: safe external URLs (`wa.me`, `chat.whatsapp.com`, `tel:`, `mailto:`, off-origin http/https) opened via `Linking.openURL`.
 * - `'block'`: dangerous or unsupported schemes (`javascript:`, `file:`, `intent:`, `data:`, `blob:`, etc.).
 */
export function classifyNavigationRequest(
  rawUrl: string | null | undefined,
  appOrigin: string,
): NavigationDecision {
  if (!rawUrl || typeof rawUrl !== 'string') return 'block';
  const trimmed = rawUrl.trim();
  if (!trimmed) return 'block';
  if (trimmed === 'about:blank') return 'allow';

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return 'block';
  }

  const expectedOrigin = originOf(appOrigin, true);
  if (
    expectedOrigin &&
    (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
    parsed.origin === expectedOrigin
  ) {
    return 'allow';
  }

  if (SAFE_EXTERNAL_SCHEMES.has(parsed.protocol)) {
    return 'external';
  }

  return 'block';
}
