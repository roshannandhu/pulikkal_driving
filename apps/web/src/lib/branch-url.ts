import { isAndroidApp } from './android';

/**
 * URL-only branch helpers (docs/02 §4.2, docs/09 §2).
 * X-Branch is derived ONLY from the /b/:slug pathname segment, never from query, body, or storage.
 */

const BRANCH_PATH_RE = /^\/b\/([^/]+)(?:\/|$)/;
const BRANCH_LOGIN_RE = /^\/b\/[^/]+\/login\/?$/;

export function getBranchSlugFromPathname(pathname: string): string | null {
  if (BRANCH_LOGIN_RE.test(pathname)) {
    return null;
  }
  const match = BRANCH_PATH_RE.exec(pathname);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

/** A path of this app: never another site, whatever a link put in the query string. */
export function isSafeInAppPath(path: string | null | undefined): path is string {
  if (!path) return false;
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return false;
  for (let i = 0; i < path.length; i++) {
    const code = path.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return false;
  }
  return true;
}

export function isPathInsideHome(next: string | null | undefined, home: string): boolean {
  if (!isSafeInAppPath(next) || !home) return false;
  return next === home || next.startsWith(`${home}/`) || next.startsWith(`${home}?`);
}

export function getBranchShortName(branch: { slug: string; name: string }): string {
  const trimmed = branch.name.trim();
  const prefix = 'Pulikkal Motor Driving School,';
  if (trimmed.startsWith(prefix)) {
    const rest = trimmed.slice(prefix.length).trim();
    if (rest) return rest;
  }
  if (branch.slug === 'pulikkal') return 'Pulikkal';
  if (trimmed.toLowerCase() === 'pulikkal motor driving school') return 'Pulikkal';
  return trimmed || branch.slug;
}

export function homeForUser(user: { role: string; branch_slug: string | null }): string {
  if (user.role === 'super_admin') return '/admin';
  return user.branch_slug ? `/b/${user.branch_slug}` : '/admin/login';
}

export function loginPathForPathname(pathname: string): string {
  if (isAndroidApp()) return '/app/login';
  const slug = getBranchSlugFromPathname(pathname);
  return slug ? `/b/${slug}/login` : '/admin/login';
}
