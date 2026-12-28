// Shared Back helper for the Android app (docs/10 §5, D-109, D-114).
// One place decides whether to pop history, fall back to a role-safe parent, or reset stacks on auth/branch changes.
import { useRouter } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { BackHandler } from 'react-native';
import { useSession } from '../session';
import { homeRouteOf } from './roles';

export interface MobileRouterLike {
  canGoBack: () => boolean;
  back: () => void;
  replace: (href: never) => void;
  canDismiss?: () => boolean;
  dismissAll?: () => void;
}

export interface BackRoleContext {
  role: string | null | undefined;
  selectedBranchSlug: string | null;
}

function normalizeRoute(route: string): string {
  const withoutQuery = route.split('?')[0]?.split('#')[0] ?? route;
  const trimmed = withoutQuery.replace(/\/+$/, '');
  return trimmed || '/';
}

/**
 * Role-safety check for mobile back fallback targets (D-109, D-114).
 * Names all four roles explicitly; rejects login/root/dev routes.
 */
export function isMobileRouteAllowedForRole(
  route: string,
  role: string | null | undefined,
  selectedBranchSlug: string | null,
): boolean {
  const path = normalizeRoute(route);
  if (path === '/' || path === '/login' || path === '/dev-kit') {
    return false;
  }

  switch (role) {
    case 'super_admin':
      if (path === '/(admin)' || path.startsWith('/(admin)/')) return true;
      if (path === '/(staff)' || path.startsWith('/(staff)/')) return Boolean(selectedBranchSlug);
      return false;
    case 'staff':
      return path === '/(staff)' || path.startsWith('/(staff)/');
    case 'instructor':
      return path === '/(instructor)' || path.startsWith('/(instructor)/');
    case 'vehicle_incharge':
      return path === '/(vehicle)' || path.startsWith('/(vehicle)/');
    default:
      return false;
  }
}

/**
 * Returns the given fallback when the signed-in role may open it; otherwise returns that role's home route
 * (or /login if there is no known role).
 */
export function resolveSafeMobileFallback(
  fallback: string,
  context?: BackRoleContext,
): string {
  if (!context) return fallback;
  if (isMobileRouteAllowedForRole(fallback, context.role, context.selectedBranchSlug)) {
    return fallback;
  }
  return homeRouteOf(context.role) ?? '/login';
}

/**
 * Goes back in navigation history when available; otherwise replaces to the role-safe logical parent
 * so deep-linked, notification-opened, or post-replace screens never dead-end or exit the app.
 */
export function goBackOrFallback(
  router: MobileRouterLike,
  fallback: string,
  context?: BackRoleContext,
): 'back' | 'fallback' {
  if (router.canGoBack()) {
    router.back();
    return 'back';
  }
  const target = resolveSafeMobileFallback(fallback, context);
  router.replace(target as never);
  return 'fallback';
}

/**
 * Clears any nested stack screens before replacing to a new root area (login, logout, branch switch,
 * session expiry), so Back can never return to login, a signed-in screen after logout, or another branch.
 */
export function resetToRoute(router: MobileRouterLike, target: string): void {
  if (typeof router.canDismiss === 'function' && router.canDismiss() && typeof router.dismissAll === 'function') {
    router.dismissAll();
  }
  router.replace(target as never);
}

// ---------------------------------------------------------------------------------------------
// Hardware Back where there is no previous screen (D-122, docs/10 section 5, T-APP-11).
// One pure function; `use-hardware-back.ts` wires it once for the whole app.
// ---------------------------------------------------------------------------------------------

export const EXIT_WINDOW_MS = 2000;
export const EXIT_TOAST = 'Press Back again to exit';

export type HardwareBackAction =
  /** Return false: expo-router / React Navigation go back (a screen or a tab is behind this one). */
  | { type: 'default' }
  /** Replace to this route (the Home tab of the role). */
  | { type: 'go'; target: string }
  /** A Super Admin on Home of an opened branch: back to "Both branches" and clear the branch. */
  | { type: 'leave_branch' }
  /** First press: show EXIT_TOAST and remember the time. */
  | { type: 'confirm_exit' }
  /** Second press within EXIT_WINDOW_MS: return false so the system closes the app. */
  | { type: 'exit' };

export interface HardwareBackInput {
  role: string | null | undefined;
  branchChosen: boolean;
  /** The route with its groups, e.g. `/(staff)/(tabs)/students` (see routeOfSegments). */
  route: string;
  /** router.canGoBack(): another screen, or an earlier tab of the history, is behind this one. */
  canGoBack: boolean;
  now: number;
  lastPressAt: number | null;
}

const GROUP_HOME: Record<string, string> = {
  '(staff)': '/(staff)/(tabs)',
  '(instructor)': '/(instructor)/(tabs)',
  '(vehicle)': '/(vehicle)/(tabs)',
};

/** `['(staff)', '(tabs)', 'students']` becomes `/(staff)/(tabs)/students`; no segments is `/`. */
export function routeOfSegments(segments: readonly string[]): string {
  return normalizeRoute(`/${segments.join('/')}`);
}

function pressAgain(now: number, lastPressAt: number | null): HardwareBackAction {
  const gap = lastPressAt === null ? null : now - lastPressAt;
  return gap !== null && gap >= 0 && gap <= EXIT_WINDOW_MS ? { type: 'exit' } : { type: 'confirm_exit' };
}

/**
 * What hardware Back does (the first row that fits applies). A sheet or dialog closes first and a
 * half-filled form asks first: both are handled before this runs (Modal.onRequestClose, usePreventRemove).
 * The app never closes on a first press.
 */
export function decideHardwareBack(input: HardwareBackInput): HardwareBackAction {
  if (input.canGoBack) return { type: 'default' };

  const parts = normalizeRoute(input.route).split('/').filter(Boolean);
  const group = parts[0] ?? '';
  const home = GROUP_HOME[group];
  const isOverview = group === '(admin)';
  const isTabs = home !== undefined && parts[1] === '(tabs)';

  if (!home || isOverview) return pressAgain(input.now, input.lastPressAt); // login, overview, anything unknown

  if (isTabs && (parts.length === 2 || (parts.length === 3 && parts[2] === 'index'))) {
    return input.role === 'super_admin' && input.branchChosen
      ? { type: 'leave_branch' }
      : pressAgain(input.now, input.lastPressAt);
  }

  // A main tab other than Home with no tab history, or an inner screen with nothing behind it and no
  // screen handler of its own: the Home tab, when this role may open it.
  if (isMobileRouteAllowedForRole(home, input.role, input.branchChosen ? 'chosen' : null)) {
    return { type: 'go', target: home };
  }
  return pressAgain(input.now, input.lastPressAt);
}

/**
 * Hook returning a callback that goes back in history or replaces to the role-safe fallback.
 */
export function useGoBack(fallback: string): () => void {
  const router = useRouter();
  const session = useSession();

  return useCallback(() => {
    goBackOrFallback(router as unknown as MobileRouterLike, fallback, {
      role: session.user?.role,
      selectedBranchSlug: session.selectedBranchSlug,
    });
  }, [fallback, router, session.selectedBranchSlug, session.user?.role]);
}

/**
 * Handles the Android hardware Back button on pushed child screens when there is no stack history
 * (deep link, notification, or opened after replace), routing to the logical parent instead of closing the app.
 */
export function useBackFallback(fallback: string, options?: { enabled?: boolean }): void {
  const router = useRouter();
  const session = useSession();
  const enabled = options?.enabled ?? true;

  useEffect(() => {
    if (!enabled) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (router.canGoBack()) {
        return false;
      }
      const target = resolveSafeMobileFallback(fallback, {
        role: session.user?.role,
        selectedBranchSlug: session.selectedBranchSlug,
      });
      router.replace(target as never);
      return true;
    });
    return () => sub.remove();
  }, [enabled, fallback, router, session.selectedBranchSlug, session.user?.role]);
}
