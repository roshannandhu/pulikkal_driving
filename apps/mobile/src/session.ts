import type { BranchRef, InstructorPermissions, User } from '@pulikkal/shared';
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';

const TOKEN_KEY = 'pm.session.token';
const LAST_BRANCH_KEY = 'pm.lastBranch';

export interface SessionSnapshot {
  status: 'loading' | 'signed_out' | 'signed_in';
  token: string | null;
  user: User | null;
  branches: BranchRef[];
  selectedBranchSlug: string | null;
  // BR-STU-18, D-093: the signed-in instructor's five switches from EP-AUTH-04; null for other roles.
  instructor: InstructorPermissions | null;
  // D-115: the person's user ID and whether a password is set, from EP-AUTH-04.
  username: string | null;
  hasPassword: boolean;
  // D-121: the office set this person's password; the app asks for their own before anything else.
  mustChangePassword: boolean;
  expiredNotice: boolean;
}

let session: SessionSnapshot = {
  status: 'loading',
  token: null,
  user: null,
  branches: [],
  selectedBranchSlug: null,
  instructor: null,
  username: null,
  hasPassword: false,
  mustChangePassword: false,
  expiredNotice: false,
};

const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getCurrentToken(): string | null {
  return session.token;
}

export function getCurrentBranchSlug(): string | null {
  if (!session.user) return null;
  if (session.user.role === 'super_admin') {
    return session.selectedBranchSlug;
  }
  return session.user.branch_slug;
}

export function getCurrentBranchName(): string {
  const slug = getCurrentBranchSlug();
  if (!slug) return 'All branches';
  return session.branches.find((b) => b.slug === slug)?.name ?? slug;
}

export function useSession(): SessionSnapshot {
  return useSyncExternalStore(subscribe, () => session);
}

export async function loadStoredSessionToken(): Promise<{ token: string | null; lastBranch: string | null }> {
  try {
    const [token, lastBranch] = await Promise.all([
      SecureStore.getItemAsync(TOKEN_KEY),
      SecureStore.getItemAsync(LAST_BRANCH_KEY),
    ]);
    return { token, lastBranch };
  } catch {
    return { token: null, lastBranch: null };
  }
}

export function setBootstrappedSignedOut(expiredNotice = false): void {
  session = {
    status: 'signed_out',
    token: null,
    user: null,
    branches: [],
    selectedBranchSlug: null,
    instructor: null,
    username: null,
    hasPassword: false,
    mustChangePassword: false,
    expiredNotice,
  };
  emit();
}

export async function setPendingToken(token: string): Promise<void> {
  session = { ...session, token };
  await SecureStore.setItemAsync(TOKEN_KEY, token).catch(() => {});
  emit();
}

export function setSignedInSession(params: {
  token: string;
  user: User;
  branches: BranchRef[];
  instructor?: InstructorPermissions | null;
  username: string | null;
  hasPassword: boolean;
  mustChangePassword?: boolean;
  preferredBranchSlug?: string | null;
}): void {
  const validPreferred =
    params.user.role === 'super_admin' &&
    params.preferredBranchSlug &&
    params.branches.some((b) => b.slug === params.preferredBranchSlug)
      ? params.preferredBranchSlug
      : null;

  session = {
    status: 'signed_in',
    token: params.token,
    user: params.user,
    branches: params.branches,
    selectedBranchSlug:
      params.user.role === 'super_admin' ? validPreferred : params.user.branch_slug,
    instructor: params.instructor ?? null,
    username: params.username,
    hasPassword: params.hasPassword,
    mustChangePassword: params.mustChangePassword ?? false,
    expiredNotice: false,
  };
  emit();
}

/** The switches were read again (after a FORBIDDEN, or by the owner's change): the screens follow. */
export function setInstructorPermissions(instructor: InstructorPermissions | null): void {
  session = { ...session, instructor };
  emit();
}

/** EP-AUTH-04 was read again after a password or user ID was saved (D-115). */
export function setAccount(account: {
  username: string | null;
  hasPassword: boolean;
  mustChangePassword?: boolean;
}): void {
  session = { ...session, ...account };
  emit();
}

export async function setSelectedBranch(slug: string | null): Promise<void> {
  session = { ...session, selectedBranchSlug: slug };
  if (slug) {
    await SecureStore.setItemAsync(LAST_BRANCH_KEY, slug).catch(() => {});
  } else {
    await SecureStore.deleteItemAsync(LAST_BRANCH_KEY).catch(() => {});
  }
  emit();
}

export async function clearSession(expired = false): Promise<void> {
  session = {
    status: 'signed_out',
    token: null,
    user: null,
    branches: [],
    selectedBranchSlug: null,
    instructor: null,
    username: null,
    hasPassword: false,
    mustChangePassword: false,
    expiredNotice: expired,
  };
  await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => {});
  emit();
}

/**
 * Stub for real Google sign-in during the frontend-first track (docs/17 §4).
 * The native OAuth package is added only in the backend track with a development build.
 */
export async function signInWithGoogleStub(): Promise<never> {
  throw new Error('Google sign-in requires a development build. Use a sample user below in mock mode.');
}
