// "Switch branch" and Back from Home of an opened branch (D-122): one way back to "Both branches".
import type { QueryClient } from '@tanstack/react-query';
import { setSelectedBranch } from '../session';
import { resetToRoute, type MobileRouterLike } from './back-navigation';

/**
 * Navigates first and clears the chosen branch in the same tick, so the (staff) layout never renders
 * once with no branch and redirects while the overview is opening.
 */
export async function leaveBranch(router: MobileRouterLike, queryClient: QueryClient): Promise<void> {
  resetToRoute(router, '/(admin)/overview');
  await setSelectedBranch(null);
  queryClient.removeQueries({ queryKey: ['b'] });
}
