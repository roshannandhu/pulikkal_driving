/**
 * Maps validated push notification tap targets (apps/api/src/modules/push/text.ts) to exact `apps/web`
 * routes for the Android WebView shell (D-119, D-127). Pure Node logic with zero RN/Expo imports.
 */
import { decidePushTap, type PushTapSession } from './push';

function normalizeRoute(route: string): string {
  const withoutQuery = route.split('?')[0]?.split('#')[0] ?? route;
  const trimmed = withoutQuery.replace(/\/+$/, '');
  return trimmed || '/';
}

/**
 * Role-safety check for mobile route paths sent by the server in push notification payloads (D-109, D-114).
 * Names all four roles explicitly; rejects login/root/dev routes.
 */
export function isMobileRouteAllowedForRole(
  route: string,
  role: string | null | undefined,
  selectedBranchSlug: string | null,
): boolean {
  const path = normalizeRoute(route);
  if (path === '/' || path === '/login' || path === '/app/login' || path === '/dev-kit') {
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
 * Converts a validated Expo-style mobile path from `PUSH_TEXT` + branch slug into the matching `apps/web` path.
 * Drops query/hash strings (no server PUSH_TEXT entry uses them) and requires numeric student IDs.
 */
export function mapMobilePushPathToWebPath(
  mobilePath: string,
  branchSlug: string | null,
): string | null {
  const route = normalizeRoute(mobilePath);

  if (route === '/(admin)' || route === '/(admin)/overview') {
    return '/admin';
  }

  if (!branchSlug || !/^[a-z0-9-]+$/i.test(branchSlug)) {
    return null;
  }

  const base = `/b/${branchSlug}`;

  if (route === '/(staff)' || route === '/(staff)/(tabs)' || route === '/(staff)/(tabs)/index') {
    return base;
  }
  if (route === '/(staff)/(tabs)/students') return `${base}/students`;
  if (route === '/(staff)/(tabs)/payments') return `${base}/payments`;
  if (route === '/(staff)/(tabs)/money') return `${base}/money`;
  if (route === '/(staff)/(tabs)/more') return base;
  if (route === '/(staff)/past-students') return `${base}/past-students`;
  if (route === '/(staff)/whatsapp') return `${base}/whatsapp`;
  if (route === '/(staff)/groups') return `${base}/groups`;
  if (route === '/(staff)/safety') return `${base}/safety-classes`;
  if (route === '/(staff)/staff') return `${base}/staff`;
  if (route === '/(staff)/paperwork') return `${base}/paperwork`;

  const studentMatch = /^\/\(staff\)\/students\/([1-9]\d*)$/.exec(route);
  if (studentMatch) {
    return `${base}/students/${studentMatch[1]}`;
  }

  if (
    route === '/(instructor)' ||
    route === '/(instructor)/(tabs)' ||
    route === '/(instructor)/(tabs)/index'
  ) {
    return `${base}/my-students`;
  }

  if (
    route === '/(vehicle)' ||
    route === '/(vehicle)/(tabs)' ||
    route === '/(vehicle)/(tabs)/index'
  ) {
    return base;
  }

  return null;
}

export type PushWebTapDecision =
  | { action: 'wait' }
  | { action: 'drop' }
  | { action: 'open'; webPath: string };

/**
 * Full end-to-end decision for tapping a push notification in the WebView shell:
 * validates role + branch isolation via `decidePushTap`, then translates to the exact web URL.
 */
export function resolvePushTapToWebPath(
  data: unknown,
  session: PushTapSession,
): PushWebTapDecision {
  const decision = decidePushTap(data, session);
  if (decision.action !== 'open') return decision;

  const branchSlug =
    decision.selectBranch ??
    (session.role === 'super_admin' ? session.selectedBranchSlug : session.branchSlug);

  const webPath = mapMobilePushPathToWebPath(decision.path, branchSlug);
  if (!webPath) return { action: 'drop' };
  return { action: 'open', webPath };
}
