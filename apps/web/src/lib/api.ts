import { createApiClient } from '@pulikkal/shared';
import { clearAndroidToken, getAndroidToken, isAndroidApp } from './android';
import { appStatus } from './app-status';
import { getBranchSlugFromPathname } from './branch-url';
import { isDesktopApp } from './desktop';

const SKIP_UNAUTH_REDIRECT_PREFIXES = [
  '/api/auth/google',
  '/api/auth/logout',
  '/api/public/',
  '/api/health',
  '/api/me',
];

function resolveRequestPath(input: RequestInfo | URL): string {
  try {
    if (typeof input === 'string') {
      return new URL(input, 'http://localhost').pathname;
    }
    if (input instanceof URL) {
      return input.pathname;
    }
    return new URL(input.url, 'http://localhost').pathname;
  } catch {
    return '';
  }
}

async function readErrorCode(res: Response): Promise<string | null> {
  try {
    const body = (await res.clone().json()) as { error?: { code?: unknown } };
    return typeof body?.error?.code === 'string' ? body.error.code : null;
  } catch {
    return null;
  }
}

async function observedFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  let effectiveInit = init;
  if (isAndroidApp()) {
    const headers = new Headers(init?.headers);
    headers.set('X-Client', 'android');
    effectiveInit = { ...init, headers };
  }

  let res: Response;
  try {
    res = await globalThis.fetch(input, effectiveInit);
  } catch (err) {
    const isAbort =
      (err instanceof DOMException && err.name === 'AbortError') ||
      (err instanceof Error && err.name === 'AbortError');
    if (!isAbort) {
      appStatus.markOffline();
    }
    throw err;
  }

  if (appStatus.getSnapshot().isOffline) {
    appStatus.markOnline();
  }

  if (res.status === 503) {
    const code = await readErrorCode(res);
    if (code === 'SERVICE_LIMIT') {
      appStatus.markServiceLimit();
    }
  } else if (res.status === 401) {
    const path = resolveRequestPath(input);
    const code = await readErrorCode(res);
    if (code === 'UNAUTHENTICATED') {
      // D-127 / docs/10 §4: any 401 UNAUTHENTICATED (including /api/me on boot) clears the dead Android token.
      if (isAndroidApp() && getAndroidToken() !== null && path === '/api/me') {
        void clearAndroidToken();
      }
      const skip = SKIP_UNAUTH_REDIRECT_PREFIXES.some((prefix) => path.startsWith(prefix));
      if (!skip) {
        appStatus.notifyUnauthenticated();
      }
    }
  }

  return res;
}

export const api = createApiClient({
  client: isAndroidApp() ? 'android' : isDesktopApp() ? 'desktop' : 'web',
  getToken: () => (isAndroidApp() ? getAndroidToken() : null),
  getBranch: () =>
    typeof window === 'undefined' ? null : getBranchSlugFromPathname(window.location.pathname),
  validateResponses: import.meta.env.DEV || import.meta.env.VITE_API_MODE === 'mock',
  fetch: observedFetch,
});
