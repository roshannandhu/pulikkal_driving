import { isAndroidApp } from './android';

/**
 * Documented localStorage helpers (docs/09 §2):
 * Keys: pm.lastLogin, pm.reduceMotion, pm.lastMethod.
 * No session token is ever stored in localStorage.
 */

export const STORAGE_KEYS = {
  lastLogin: 'pm.lastLogin',
  reduceMotion: 'pm.reduceMotion',
  lastMethod: 'pm.lastMethod',
} as const;

const VALID_LOGIN_PATH = /^(?:\/admin\/login|\/b\/[a-z0-9-]{2,20}\/login)$/;

export function getLastLoginPath(): string {
  if (isAndroidApp()) return '/app/login';
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.lastLogin);
    if (raw && VALID_LOGIN_PATH.test(raw)) {
      return raw;
    }
  } catch {
    // localStorage may be unavailable
  }
  return '/admin/login';
}

export function setLastLoginPath(path: string): void {
  if (!VALID_LOGIN_PATH.test(path)) return;
  try {
    localStorage.setItem(STORAGE_KEYS.lastLogin, path);
  } catch {
    // localStorage may be unavailable
  }
}

export function getLastPaymentMethod(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEYS.lastMethod);
  } catch {
    return null;
  }
}

export function setLastPaymentMethod(method: string): void {
  try {
    localStorage.setItem(STORAGE_KEYS.lastMethod, method);
  } catch {
    // localStorage may be unavailable
  }
}
