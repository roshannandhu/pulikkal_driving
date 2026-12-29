import type { MeResponse } from '@pulikkal/shared';
import type { QueryClient } from '@tanstack/react-query';
import {
  androidNotifyBackResult,
  isAndroidApp,
  onAndroidEvent,
} from './android';
import {
  closeTopOverlay,
  decideAndroidWebBack,
  hasOpenOverlay,
  hasTrackedHistoryForUser,
  isPathAllowedForUser,
  resetNavigationHistory,
} from './back-navigation';
import { getBranchSlugFromPathname } from './branch-url';
import { queryKeys } from './query-keys';

export interface AndroidBridgeRouter {
  readonly state: { location: { pathname: string; search: string } };
  navigate: {
    (delta: number): Promise<void> | void;
    (to: string, opts?: { replace?: boolean }): Promise<void> | void;
  };
}

function dismissOpenRadixPopper(): boolean {
  if (typeof document === 'undefined') return false;
  const openPopper = document.querySelector(
    '[data-radix-popper-content-wrapper] [data-state="open"], [role="menu"][data-state="open"]',
  );
  if (!openPopper) return false;
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  return true;
}

/**
 * Checks whether the non-dismissible ForcedPasswordDialog (D-121) is mounted in the DOM.
 * Relying on the rendered marker ensures Back unblocks immediately once the user saves their password
 * even while `/api/me` is still refetching.
 */
function isForcedPasswordVisible(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(document.querySelector('[data-forced-password="true"]'));
}

function clearBranchQueriesIfCrossingArea(
  queryClient: QueryClient,
  currentPathname: string,
  targetPathname: string,
): void {
  const fromBranch = getBranchSlugFromPathname(currentPathname);
  const toBranch = getBranchSlugFromPathname(targetPathname);
  if (fromBranch !== toBranch) {
    queryClient.removeQueries({ predicate: (q) => q.queryKey[0] === 'b' });
    resetNavigationHistory();
  }
}

/**
 * Connects native Android WebView events (hardware Back D-122, foreground return, push tap navigation)
 * to the React Router and TanStack Query instances (D-127).
 * Safe no-op outside the Android APK.
 */
export function registerAndroidBridge(
  router: AndroidBridgeRouter,
  queryClient: QueryClient,
): () => void {
  if (!isAndroidApp()) return () => {};

  const unsubBack = onAndroidEvent('hardware_back', () => {
    const me = queryClient.getQueryData<MeResponse>(queryKeys.me);
    const mustChangePassword = isForcedPasswordVisible();

    if (mustChangePassword) {
      androidNotifyBackResult('handled');
      return;
    }

    // Popovers/dropdown menus sit above drawers and dialogs; close them first on hardware Back.
    if (dismissOpenRadixPopper()) {
      androidNotifyBackResult('handled');
      return;
    }

    const currentPathname = router.state.location.pathname;
    const decision = decideAndroidWebBack({
      pathname: currentPathname,
      user: me?.user ?? null,
      branches: me?.branches ?? [],
      mustChangePassword,
      hasOverlay: hasOpenOverlay(),
      canGoBack: hasTrackedHistoryForUser(me?.user ?? null, me?.branches ?? []),
    });

    switch (decision.action) {
      case 'ignore':
        androidNotifyBackResult('handled');
        return;
      case 'close_overlay':
        closeTopOverlay();
        androidNotifyBackResult('handled');
        return;
      case 'history_back':
        void router.navigate(-1);
        androidNotifyBackResult('handled');
        return;
      case 'replace':
        clearBranchQueriesIfCrossingArea(queryClient, currentPathname, decision.target);
        void router.navigate(decision.target, { replace: true });
        androidNotifyBackResult('handled');
        return;
      case 'confirm_exit':
        androidNotifyBackResult('confirm_exit');
        return;
    }
  });

  const unsubForeground = onAndroidEvent('app_foreground', () => {
    void queryClient.invalidateQueries({ refetchType: 'active' });
  });

  const unsubNavigate = onAndroidEvent('navigate', (payload) => {
    if (isForcedPasswordVisible()) return;
    const path =
      payload && typeof payload === 'object' && 'path' in payload
        ? (payload as { path?: unknown }).path
        : null;
    if (typeof path !== 'string' || !path.startsWith('/')) return;
    const me = queryClient.getQueryData<MeResponse>(queryKeys.me);
    if (!me?.user) return;
    if (!isPathAllowedForUser(path, me.user, me.branches)) return;
    clearBranchQueriesIfCrossingArea(queryClient, router.state.location.pathname, path);
    void router.navigate(path);
  });

  return () => {
    unsubBack();
    unsubForeground();
    unsubNavigate();
  };
}
