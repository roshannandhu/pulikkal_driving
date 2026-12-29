import { type BranchRef, type Role, type User } from '@pulikkal/shared';
import { ArrowLeft } from 'lucide-react';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { type BlockerFunction, useBlocker, useLocation, useNavigate, useNavigationType } from 'react-router';
import { useMe } from '../features/auth/api';
import { homeForUser } from './branch-url';

interface HistoryEntry {
  key: string;
  pathname: string;
  search: string;
  userId: number;
  role: Role;
}

interface OverlayEntry {
  id: string;
  onBack: () => void;
}

const LOGIN_PATH_RE = /^\/(?:admin\/login|app\/login|desktop-login|b\/[^/]+\/login)\/?$/;
const DEV_PATH_RE = /^\/dev(?:\/|$)/;
const ADMIN_ALLOWED_SUBPATHS = new Set(['', 'branches', 'users', 'whatsapp', 'audit']);

const STAFF_SINGLE_SEGMENTS = new Set([
  '',
  'students',
  'past-students',
  'payments',
  'dues',
  'groups',
  'safety-classes',
  'money',
  'paperwork',
  'staff',
  'whatsapp',
  'reports',
  'settings',
]);

const SUPER_ADMIN_EXTRA_SUBPATHS = new Set(['whatsapp/settings', 'audit']);
const EMPTY_BRANCHES: readonly BranchRef[] = [];

let historyEntries: HistoryEntry[] = [];
let historyIndex = -1;
let historyVersion = 0;
const historyListeners = new Set<() => void>();

function emitHistoryChange() {
  historyVersion += 1;
  for (const listener of historyListeners) {
    listener();
  }
}

function subscribeHistory(listener: () => void) {
  historyListeners.add(listener);
  return () => {
    historyListeners.delete(listener);
  };
}

function getHistoryVersion() {
  return historyVersion;
}

function normalizePathname(raw: string): string {
  const withoutQuery = raw.split('?')[0]?.split('#')[0] ?? raw;
  const trimmed = withoutQuery.replace(/\/+$/, '');
  return trimmed || '/';
}

function isStaffBranchSubpathAllowed(subpath: string): boolean {
  if (STAFF_SINGLE_SEGMENTS.has(subpath)) return true;
  if (subpath === 'students/import') return true;
  if (subpath === 'whatsapp/templates') return true;
  if (/^students\/[^/]+$/.test(subpath)) return true;
  if (/^payments\/[^/]+\/receipt$/.test(subpath)) return true;
  if (/^groups\/[^/]+$/.test(subpath)) return true;
  if (/^safety-classes\/[^/]+$/.test(subpath)) return true;
  if (/^staff\/[^/]+$/.test(subpath)) return true;
  if (/^reports\/[^/]+$/.test(subpath)) return true;
  return false;
}

/**
 * Checks whether a web route pathname is an allowed signed-in screen for the given user (D-109, D-114).
 * Every role is named explicitly: super_admin, staff, instructor, vehicle_incharge.
 */
export function isPathAllowedForUser(
  rawPath: string,
  user: User | null | undefined,
  branches: readonly BranchRef[] = [],
): boolean {
  if (!user) return false;
  const pathname = normalizePathname(rawPath);

  if (pathname === '/' || LOGIN_PATH_RE.test(pathname) || DEV_PATH_RE.test(pathname)) {
    return false;
  }

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    if (user.role !== 'super_admin') return false;
    const sub = pathname === '/admin' ? '' : pathname.slice('/admin/'.length);
    return ADMIN_ALLOWED_SUBPATHS.has(sub);
  }

  const branchMatch = /^\/b\/([^/]+)(?:\/(.*))?$/.exec(pathname);
  if (!branchMatch) return false;

  let slug = branchMatch[1];
  try {
    slug = decodeURIComponent(slug);
  } catch {
    // Keep raw segment if malformed.
  }
  const subpath = branchMatch[2] ?? '';

  switch (user.role) {
    case 'super_admin': {
      if (branches.length > 0 && !branches.some((b) => b.slug === slug)) return false;
      return isStaffBranchSubpathAllowed(subpath) || SUPER_ADMIN_EXTRA_SUBPATHS.has(subpath);
    }
    case 'staff': {
      if (user.branch_slug !== slug) return false;
      return isStaffBranchSubpathAllowed(subpath);
    }
    case 'instructor': {
      if (user.branch_slug !== slug) return false;
      return subpath === '' || subpath === 'my-students';
    }
    case 'vehicle_incharge': {
      if (user.branch_slug !== slug) return false;
      return subpath === '';
    }
    default:
      return false;
  }
}

export function resetNavigationHistory(): void {
  historyEntries = [];
  historyIndex = -1;
  emitHistoryChange();
}

export function recordNavigation(
  entry: HistoryEntry,
  navType: 'POP' | 'PUSH' | 'REPLACE',
): void {
  const current = historyIndex >= 0 ? historyEntries[historyIndex] : undefined;

  // Never inherit history across a user or role change.
  if (current && (current.userId !== entry.userId || current.role !== entry.role)) {
    historyEntries = [entry];
    historyIndex = 0;
    emitHistoryChange();
    return;
  }

  if (current && current.key === entry.key) {
    if (current.pathname !== entry.pathname || current.search !== entry.search) {
      historyEntries[historyIndex] = entry;
      emitHistoryChange();
    }
    return;
  }

  if (navType === 'PUSH') {
    historyEntries = [...historyEntries.slice(0, historyIndex + 1), entry];
    historyIndex = historyEntries.length - 1;
    emitHistoryChange();
    return;
  }

  if (navType === 'REPLACE') {
    if (historyIndex >= 0) {
      historyEntries[historyIndex] = entry;
    } else {
      historyEntries = [entry];
      historyIndex = 0;
    }
    emitHistoryChange();
    return;
  }

  // POP: find existing key in the tracked stack; if not present (initial mount or external jump), start/append cleanly.
  const existingIndex = historyEntries.findIndex((item) => item.key === entry.key);
  if (existingIndex !== -1) {
    historyIndex = existingIndex;
    historyEntries[existingIndex] = entry;
    emitHistoryChange();
    return;
  }

  if (historyIndex === -1) {
    historyEntries = [entry];
    historyIndex = 0;
  } else {
    historyEntries = [...historyEntries.slice(0, historyIndex + 1), entry];
    historyIndex = historyEntries.length - 1;
  }
  emitHistoryChange();
}

function getPreviousAllowedEntry(
  user: User | null | undefined,
  branches: readonly BranchRef[],
): HistoryEntry | null {
  if (!user || historyIndex <= 0) return null;
  const prev = historyEntries[historyIndex - 1];
  if (!prev) return null;
  if (prev.userId !== user.id || prev.role !== user.role) return null;
  if (!isPathAllowedForUser(prev.pathname, user, branches)) return null;
  return prev;
}

export function hasTrackedHistoryForUser(
  user: User | null | undefined,
  branches: readonly BranchRef[] = EMPTY_BRANCHES,
): boolean {
  return getPreviousAllowedEntry(user, branches) !== null;
}

export type AndroidWebBackDecision =
  | { action: 'ignore' }
  | { action: 'close_overlay' }
  | { action: 'history_back' }
  | { action: 'replace'; target: string }
  | { action: 'confirm_exit' };

export interface AndroidWebBackInput {
  pathname: string;
  user: User | null | undefined;
  branches: readonly BranchRef[];
  mustChangePassword: boolean;
  hasOverlay: boolean;
  canGoBack: boolean;
}

function logicalBranchParent(slug: string, subpath: string): string {
  const base = `/b/${slug}`;
  if (subpath === 'students/import' || /^students\/[^/]+$/.test(subpath)) {
    return `${base}/students`;
  }
  if (/^payments\/[^/]+\/receipt$/.test(subpath)) {
    return `${base}/payments`;
  }
  if (/^groups\/[^/]+$/.test(subpath)) {
    return `${base}/groups`;
  }
  if (/^safety-classes\/[^/]+$/.test(subpath)) {
    return `${base}/safety-classes`;
  }
  if (/^staff\/[^/]+$/.test(subpath)) {
    return `${base}/staff`;
  }
  if (/^reports\/[^/]+$/.test(subpath)) {
    return `${base}/reports`;
  }
  if (subpath === 'whatsapp/templates' || subpath === 'whatsapp/settings') {
    return `${base}/whatsapp`;
  }
  return base;
}

/**
 * Pure D-122 hardware Back decision for the Android WebView shell (D-127).
 * Order:
 * 1. Forced password sheet (D-121) blocks Back completely.
 * 2. Open dialog/drawer/sheet closes first.
 * 3. Super Admin on exact branch home (/b/:slug) returns to /admin (even if another branch sits in history).
 * 4. Tracked role-safe in-app history navigates back (and runs any active dirty-form blocker).
 * 5. Public password recovery pages return to /app/login.
 * 6. Login screen and /admin trigger the native 2-second "Press Back again to exit" toast.
 * 7. /admin/* subpages return to /admin for super_admin.
 * 8. Branch home (/b/:slug) triggers confirm_exit for non-SA roles.
 * 9. Inner branch screens with empty history return to their documented logical parent (D-114/D-122 row 4),
 *    falling back to /b/:slug (branch Home tab) when allowed.
 */
export function decideAndroidWebBack(input: AndroidWebBackInput): AndroidWebBackDecision {
  if (input.mustChangePassword) return { action: 'ignore' };
  if (input.hasOverlay) return { action: 'close_overlay' };

  const pathname = normalizePathname(input.pathname);
  const branchMatch = /^\/b\/([^/]+)(?:\/(.*))?$/.exec(pathname);

  // D-122 row 6: Super Admin on branch home always goes back to "Both branches" (/admin), never another branch.
  if (branchMatch && !(branchMatch[2] ?? '') && input.user?.role === 'super_admin') {
    return { action: 'replace', target: '/admin' };
  }

  if (input.canGoBack) return { action: 'history_back' };

  if (pathname === '/forgot-password' || pathname === '/reset-password') {
    return { action: 'replace', target: '/app/login' };
  }

  if (pathname === '/' || LOGIN_PATH_RE.test(pathname) || pathname === '/admin') {
    return { action: 'confirm_exit' };
  }

  if (pathname.startsWith('/admin/')) {
    return input.user?.role === 'super_admin'
      ? { action: 'replace', target: '/admin' }
      : { action: 'confirm_exit' };
  }

  if (branchMatch) {
    const slug = branchMatch[1];
    const subpath = branchMatch[2] ?? '';
    if (!subpath) {
      return { action: 'confirm_exit' };
    }
    const parent = logicalBranchParent(slug, subpath);
    if (input.user && isPathAllowedForUser(parent, input.user, input.branches)) {
      return { action: 'replace', target: parent };
    }
    const branchHome = `/b/${slug}`;
    if (input.user && isPathAllowedForUser(branchHome, input.user, input.branches)) {
      return { action: 'replace', target: branchHome };
    }
    if (input.user) {
      return { action: 'replace', target: homeForUser(input.user) };
    }
  }

  return { action: 'confirm_exit' };
}

/**
 * Mounted once inside AppShell so every signed-in navigation is tracked (D-114).
 */
export function useTrackNavigation(user: User): void {
  const location = useLocation();
  const navType = useNavigationType();

  useLayoutEffect(() => {
    recordNavigation(
      {
        key: location.key,
        pathname: location.pathname,
        search: location.search,
        userId: user.id,
        role: user.role,
      },
      navType,
    );
  }, [location.key, location.pathname, location.search, navType, user.id, user.role]);
}

/**
 * Shared back helper for web screens (D-114).
 * Goes back in history when a role-safe in-app entry exists; otherwise replaces to the
 * screen's logical parent (or the user's home if that parent is not allowed for their role).
 */
export function useGoBack(fallbackPath: string): { goBack: () => void; canGoBack: boolean } {
  const navigate = useNavigate();
  const meQuery = useMe();
  const user = meQuery.data?.user ?? null;
  const branches = meQuery.data?.branches ?? EMPTY_BRANCHES;

  useSyncExternalStore(subscribeHistory, getHistoryVersion, getHistoryVersion);
  const canGoBack = getPreviousAllowedEntry(user, branches) !== null;

  const goBack = useCallback(() => {
    const prev = getPreviousAllowedEntry(user, branches);
    if (prev) {
      navigate(-1);
      return;
    }
    const target =
      user && !isPathAllowedForUser(fallbackPath, user, branches)
        ? homeForUser(user)
        : fallbackPath;
    navigate(target, { replace: true });
  }, [branches, fallbackPath, navigate, user]);

  return { goBack, canGoBack };
}

export interface BackButtonProps {
  fallback: string;
  fallbackLabel?: string;
  className?: string;
}

/**
 * Shared Back button built on useGoBack (D-114).
 * Shows "Back" when returning to in-app history, or fallbackLabel (default "Back") when opened directly.
 */
export function BackButton({ fallback, fallbackLabel, className }: BackButtonProps) {
  const { goBack, canGoBack } = useGoBack(fallback);
  const label = canGoBack ? 'Back' : (fallbackLabel ?? 'Back');

  return (
    <button
      type="button"
      onClick={goBack}
      className={
        className ??
        'inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center gap-1.5 text-[14px] font-semibold text-text-secondary hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black md:min-h-0 md:min-w-0'
      }
    >
      <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}

// ---------------------------------------------------------------------------
// Shared LIFO overlay Back stack + unified page-leave blocker (D-114).
// React Router 7 only allows one active useBlocker per router, so OverlayBackBlocker
// coordinates both open overlays (highest priority on POP) and dirty-page leave guards.
// ---------------------------------------------------------------------------

export interface PageLeaveBlockerState {
  state: 'idle' | 'blocked';
  proceed: () => void;
  reset: () => void;
}

interface PageBlockerRegistration {
  id: string;
  shouldBlock: () => boolean;
}

let overlayStack: OverlayEntry[] = [];
let pageBlockers: PageBlockerRegistration[] = [];
let activePageBlockerId: string | null = null;
let routerProceedFn: (() => void) | null = null;
let routerResetFn: (() => void) | null = null;
let pageBlockerVersion = 0;
const pageBlockerListeners = new Set<() => void>();

function emitPageBlockerChange() {
  pageBlockerVersion += 1;
  for (const listener of pageBlockerListeners) {
    listener();
  }
}

function subscribePageBlocker(listener: () => void) {
  pageBlockerListeners.add(listener);
  return () => {
    pageBlockerListeners.delete(listener);
  };
}

function getPageBlockerVersion() {
  return pageBlockerVersion;
}

export function hasOpenOverlay(): boolean {
  return overlayStack.length > 0;
}

export function closeTopOverlay(): boolean {
  const top = overlayStack[overlayStack.length - 1];
  if (!top) return false;
  top.onBack();
  return true;
}

export function resetOverlayStackForTests(): void {
  overlayStack = [];
  pageBlockers = [];
  activePageBlockerId = null;
  routerProceedFn = null;
  routerResetFn = null;
  emitPageBlockerChange();
}

/**
 * Registers an open dialog, confirm dialog, drawer, or command menu so browser Back closes it
 * first without mutating the URL or leaving the underlying page (D-114).
 */
export function useOverlayBackHandler(open: boolean, onBack: () => void): void {
  const id = useId();
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (!open) return;
    const entry: OverlayEntry = {
      id,
      onBack: () => onBackRef.current(),
    };
    overlayStack = [...overlayStack.filter((item) => item.id !== id), entry];
    return () => {
      overlayStack = overlayStack.filter((item) => item.id !== id);
    };
  }, [open, id]);
}

/**
 * Page-level unsaved-changes blocker that shares the single AppShell router blocker so
 * overlays always close on Back first without triggering "A router only supports one blocker at a time".
 */
export function usePageLeaveBlocker(when: boolean): PageLeaveBlockerState {
  const id = useId();
  const whenRef = useRef(when);
  whenRef.current = when;

  useEffect(() => {
    const reg: PageBlockerRegistration = { id, shouldBlock: () => whenRef.current };
    pageBlockers = [...pageBlockers.filter((b) => b.id !== id), reg];
    return () => {
      pageBlockers = pageBlockers.filter((b) => b.id !== id);
      if (activePageBlockerId === id) {
        activePageBlockerId = null;
        routerProceedFn = null;
        routerResetFn = null;
        emitPageBlockerChange();
      }
    };
  }, [id]);

  useSyncExternalStore(subscribePageBlocker, getPageBlockerVersion, getPageBlockerVersion);

  const isBlocked = activePageBlockerId === id;
  return {
    state: isBlocked ? 'blocked' : 'idle',
    proceed: () => {
      if (activePageBlockerId !== id) return;
      const fn = routerProceedFn;
      activePageBlockerId = null;
      routerProceedFn = null;
      routerResetFn = null;
      emitPageBlockerChange();
      fn?.();
    },
    reset: () => {
      if (activePageBlockerId !== id) return;
      const fn = routerResetFn;
      activePageBlockerId = null;
      routerProceedFn = null;
      routerResetFn = null;
      emitPageBlockerChange();
      fn?.();
    },
  };
}

/**
 * Mounted once inside AppShell (always inside a Data Router). The sole useBlocker in the app:
 * intercepts browser Back (POP) while any overlay is open (closing the topmost overlay),
 * and delegates to any active page-leave blocker otherwise.
 */
export function OverlayBackBlocker() {
  const blockedKindRef = useRef<'overlay' | string | null>(null);

  const shouldBlock = useCallback<BlockerFunction>(({ historyAction }) => {
    if (historyAction === 'POP' && hasOpenOverlay()) {
      blockedKindRef.current = 'overlay';
      return true;
    }
    const activePage = pageBlockers.find((b) => b.shouldBlock());
    if (activePage) {
      blockedKindRef.current = activePage.id;
      return true;
    }
    blockedKindRef.current = null;
    return false;
  }, []);

  const blocker = useBlocker(shouldBlock);

  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    const kind = blockedKindRef.current;
    blockedKindRef.current = null;
    if (kind === 'overlay') {
      blocker.reset();
      closeTopOverlay();
      return;
    }
    if (kind) {
      activePageBlockerId = kind;
      routerProceedFn = () => blocker.proceed();
      routerResetFn = () => blocker.reset();
      emitPageBlockerChange();
      return;
    }
    blocker.proceed();
  }, [blocker]);

  return null;
}
