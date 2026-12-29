// D-119: push notifications. Pure logic; the expo-notifications calls live in push-native.ts.
import { isMobileRouteAllowedForRole } from './push-web-path';

/** Android channels (id, name shown in Android settings). The server names one in each push. */
export const PUSH_CHANNELS = [
  { id: 'students', name: 'Students' },
  { id: 'money', name: 'Money' },
  { id: 'system', name: 'System' },
  { id: 'summary', name: 'Daily summary' },
] as const;

// Legacy RN copy retained for push.test.ts; under D-127 AndroidPushPrompt.tsx owns the
// web-shell wording ("Could not turn alerts on. Try again from your profile menu.").
export const PUSH_ASK_TITLE = 'Get alerts about tests, payments and problems?';
export const PUSH_ASK_BODY = 'You can turn each kind off in Android settings.';
export const PUSH_BLOCKED_TEXT = 'Notifications are blocked. Turn them on in Android settings.';
export const PUSH_FAILED_TEXT = 'Could not turn alerts on. Try again from More.';
export const PUSH_FAILED_ROW_TEXT = 'Could not turn alerts on. Try again.';
/** EP-PUSH-01 answers 404 on a server that is before stage B14. */
export const PUSH_NOT_READY_TEXT = 'Alerts are not switched on yet.';

/** What to tell the person when turning alerts on failed: where it failed decides the wording. */
export function pushFailureText(err: unknown, where: 'sheet' | 'row'): string {
  const e = err as { status?: unknown; code?: unknown } | null;
  if (e && typeof e === 'object' && (e.status === 404 || e.code === 'NOT_FOUND')) return PUSH_NOT_READY_TEXT;
  return where === 'sheet' ? PUSH_FAILED_TEXT : PUSH_FAILED_ROW_TEXT;
}

// --- Asked once -----------------------------------------------------------------------------------

/** What SecureStore `pm.pushAsked` holds: nothing yet, "Turn on" or "Not now". */
export type PushChoice = 'on' | 'off' | null;

export function parsePushChoice(stored: string | null | undefined): PushChoice {
  return stored === 'on' || stored === 'off' ? stored : null;
}

/** The question appears once, after sign-in, and never when the build has no project ID. */
export function shouldAskForPush(configured: boolean, choice: PushChoice): boolean {
  return configured && choice === null;
}

export type PushPermission = 'granted' | 'askable' | 'blocked';

export function pushPermissionOf(status: { granted: boolean; canAskAgain: boolean }): PushPermission {
  if (status.granted) return 'granted';
  return status.canAskAgain ? 'askable' : 'blocked';
}

/** MOB-MORE "Notifications": On only when the person chose it and Android allows it. */
export function isPushOn(choice: PushChoice, permission: PushPermission): boolean {
  return choice === 'on' && permission === 'granted';
}

// --- A tap on a notification ----------------------------------------------------------------------

/**
 * `data.path` must be an in-app route the signed-in role may open (the rule of D-114). Anything that
 * could leave the app or climb out of the role's area is refused.
 */
export function isSafePushPath(
  path: unknown,
  role: string | null | undefined,
  selectedBranchSlug: string | null,
): path is string {
  if (typeof path !== 'string' || path.length > 200) return false;
  if (!path.startsWith('/') || path.startsWith('//')) return false;
  if (path.includes('\\') || path.includes('://') || /\s/.test(path)) return false;
  const route = path.split('?')[0]?.split('#')[0] ?? '';
  if (route.split('/').some((part) => part === '..' || part === '.')) return false;
  return isMobileRouteAllowedForRole(path, role, selectedBranchSlug);
}

export interface PushTapSession {
  status: 'loading' | 'signed_out' | 'signed_in';
  role: string | null | undefined;
  /** The person's own branch (staff, instructor, Vehicle In-charge); null for a Super Admin. */
  branchSlug: string | null;
  /** The branches a Super Admin may open. */
  branchSlugs: string[];
  selectedBranchSlug: string | null;
}

export type PushTapDecision =
  /** The session is still being read: decide again when it is known. */
  | { action: 'wait' }
  /** Signed out (sign-in comes first, the path is dropped) or an unsafe or foreign push. */
  | { action: 'drop' }
  /** Open `path`; for a Super Admin, select `selectBranch` first when it is not null. */
  | { action: 'open'; path: string; selectBranch: string | null };

export function decidePushTap(data: unknown, session: PushTapSession): PushTapDecision {
  if (session.status === 'loading') return { action: 'wait' };
  if (session.status !== 'signed_in') return { action: 'drop' };
  if (typeof data !== 'object' || data === null) return { action: 'drop' };
  const { path, branch } = data as { path?: unknown; branch?: unknown };
  if (branch !== undefined && branch !== null && typeof branch !== 'string') return { action: 'drop' };

  if (session.role === 'super_admin') {
    if (branch && !session.branchSlugs.includes(branch)) return { action: 'drop' };
    const target = branch || session.selectedBranchSlug;
    if (!isSafePushPath(path, session.role, target)) return { action: 'drop' };
    return { action: 'open', path, selectBranch: branch && branch !== session.selectedBranchSlug ? branch : null };
  }

  // The server chooses the branch of everyone else; a push that names another branch is not theirs.
  if (branch && branch !== session.branchSlug) return { action: 'drop' };
  if (!isSafePushPath(path, session.role, session.selectedBranchSlug)) return { action: 'drop' };
  return { action: 'open', path, selectBranch: null };
}
