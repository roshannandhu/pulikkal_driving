import { ApiError, createApiClient, type ConfirmItem } from '@pulikkal/shared';
import { normalizeMobileApiBaseUrl } from './lib/api-url';
import { nonApiErrorText } from './lib/error-text';
import { onlineState } from './lib/online';
import {
  clearSession,
  getCurrentBranchSlug,
  getCurrentToken,
  loadStoredSessionToken,
  setBootstrappedSignedOut,
  setAccount,
  setPendingToken,
  setInstructorPermissions,
  setSignedInSession,
} from './session';
import { toast } from './ui/Toast';

export const IS_MOCK_MODE = process.env.EXPO_PUBLIC_API_MODE === 'mock';

const SKIP_UNAUTH_PREFIXES = ['/api/auth/google', '/api/auth/logout', '/api/health', '/api/me'];

let mockInstalled = false;

function ensureStructuredClone(): void {
  if (typeof globalThis.structuredClone !== 'function') {
    globalThis.structuredClone = <T>(value: T): T =>
      value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);
  }
}

export async function ensureMockInstalled(): Promise<void> {
  if (!IS_MOCK_MODE || mockInstalled) return;
  mockInstalled = true;
  ensureStructuredClone();
  const { installMockApi } = await import('@pulikkal/mock-api');
  installMockApi();
}

function getRequestPath(input: RequestInfo | URL): string {
  try {
    if (typeof input === 'string') return new URL(input, 'http://localhost').pathname;
    if (input instanceof URL) return input.pathname;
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

export async function observedFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (IS_MOCK_MODE) {
    await ensureMockInstalled();
  }

  let res: Response;
  try {
    res = await globalThis.fetch(input, init);
  } catch (err) {
    onlineState.markOffline();
    throw err;
  }

  onlineState.markOnline();

  if (res.status === 503) {
    const code = await readErrorCode(res);
    if (code === 'SERVICE_LIMIT') {
      onlineState.markServiceLimit();
    }
  } else if (res.status === 401) {
    const path = getRequestPath(input);
    const skip = SKIP_UNAUTH_PREFIXES.some((prefix) => path.startsWith(prefix));
    if (!skip) {
      const code = await readErrorCode(res);
      if (code === 'UNAUTHENTICATED') {
        void clearSession(true);
      }
    }
  }

  return res;
}

export const API_BASE_URL = normalizeMobileApiBaseUrl(process.env.EXPO_PUBLIC_API_BASE_URL);

export const api = createApiClient({
  client: 'android',
  baseUrl: API_BASE_URL,
  getToken: () => getCurrentToken(),
  getBranch: () => getCurrentBranchSlug(),
  validateResponses: __DEV__ || IS_MOCK_MODE,
  fetch: observedFetch,
});

export async function bootstrapSession(): Promise<void> {
  if (IS_MOCK_MODE) {
    await ensureMockInstalled();
  }
  const { token, lastBranch } = await loadStoredSessionToken();
  if (!token) {
    setBootstrappedSignedOut(false);
    return;
  }

  await setPendingToken(token);
  try {
    const me = await api.epAuth04();
    setSignedInSession({
      token,
      user: me.user,
      branches: me.branches,
      instructor: me.instructor,
      username: me.username,
      hasPassword: me.has_password,
      mustChangePassword: me.must_change_password ?? false,
      preferredBranchSlug: lastBranch,
    });
  } catch (err) {
    if (err instanceof ApiError && err.code === 'UNAUTHENTICATED') {
      await clearSession(true);
      return;
    }
    setBootstrappedSignedOut(false);
  }
}

export async function completeTokenSignIn(token: string) {
  await setPendingToken(token);
  const me = await api.epAuth04();
  setSignedInSession({
    token,
    user: me.user,
    branches: me.branches,
    instructor: me.instructor,
    username: me.username,
    hasPassword: me.has_password,
    mustChangePassword: me.must_change_password ?? false,
    preferredBranchSlug: null,
  });
  return me;
}

/**
 * docs/10 MOB-CLASS-TAP, MOB-ENROL: after a FORBIDDEN on Take payment, Add extra classes, a licence step or
 * Add student (a switch was turned off), EP-AUTH-04 is read again so the control disappears (D-093).
 */
export async function refreshInstructorPermissions(): Promise<void> {
  try {
    const me = await api.epAuth04();
    setInstructorPermissions(me.instructor);
  } catch {
    // The next sign-in or refresh reads it again; the screen keeps what it has.
  }
}

/** docs/10 MOB-MORE (D-115): after a password or a user ID is saved, EP-AUTH-04 is read again. */
export async function refreshAccount(): Promise<void> {
  try {
    const me = await api.epAuth04();
    setAccount({
      username: me.username,
      hasPassword: me.has_password,
      mustChangePassword: me.must_change_password ?? false,
    });
  } catch {
    // The next sign-in reads it again; the screen keeps what it has.
  }
}

export interface HandleMobileErrorOptions {
  ruleMessages?: Record<string, string>;
  onFieldErrors?: (fields: Record<string, string>) => void;
  onConfirmRequired?: (items: ConfirmItem[]) => void;
  onRuleError?: (message: string, code: string) => void;
  onForbidden?: () => void;
}

/**
 * Centralised error handler following docs/10 §9.
 */
export function handleMobileApiError(err: unknown, options: HandleMobileErrorOptions = {}): void {
  if (!(err instanceof ApiError)) {
    // "No internet connection" only when the request got no answer (docs/10 section 9).
    toast.error(nonApiErrorText(err));
    return;
  }

  if (err.code === 'VALIDATION' && err.fields) {
    if (options.onFieldErrors) {
      options.onFieldErrors(err.fields);
    } else {
      const first = Object.values(err.fields)[0];
      toast.error(first ?? err.message);
    }
    return;
  }

  if (err.code === 'CONFIRM_REQUIRED' && err.confirm && options.onConfirmRequired) {
    options.onConfirmRequired(err.confirm);
    return;
  }

  if (err.code === 'FORBIDDEN' || err.code === 'BRANCH_FORBIDDEN') {
    toast.error(options.ruleMessages?.[err.code] ?? err.message);
    options.onForbidden?.();
    return;
  }

  if (err.code === 'SERVICE_LIMIT') {
    onlineState.markServiceLimit();
    return;
  }

  if (err.code === 'INTERNAL') {
    toast.error(err.requestId ? `Something went wrong (${err.requestId})` : 'Something went wrong');
    return;
  }

  const ruleMsg = options.ruleMessages?.[err.code] ?? err.message;
  if (options.onRuleError) {
    options.onRuleError(ruleMsg, err.code);
  } else {
    toast.error(ruleMsg);
  }
}
