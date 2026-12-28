// D-118: the update check of the Android app. Pure logic; the expo-updates calls are passed in
// (app-update-native.ts), so mock mode and tests never load the native module.

export type UpdateState = 'idle' | 'checking' | 'latest' | 'ready' | 'failed';

/** An automatic check (launch, back to the foreground) runs at most once an hour. */
export const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;

/** What MOB-MORE shows under "Check for update". */
export const UPDATE_STATE_TEXT: Record<UpdateState, string | null> = {
  idle: null,
  checking: 'Checking…',
  latest: 'You have the latest version.',
  ready: 'Update ready. Restart to use it.',
  failed: 'Could not check. Try again.',
};

export function shouldCheckForUpdate(lastCheckAt: number | null, now: number): boolean {
  return lastCheckAt === null || now - lastCheckAt >= UPDATE_CHECK_INTERVAL_MS;
}

export interface UpdateNative {
  /** False in Expo Go, in a development build and when no project ID was set at build time. */
  isEnabled: () => Promise<boolean>;
  /** True when the server has an update for this build. */
  check: () => Promise<boolean>;
  /** Downloads it; true when a new update now waits for the next start. */
  fetch: () => Promise<boolean>;
}

export interface UpdateChecker {
  getState: () => UpdateState;
  subscribe: (listener: () => void) => () => void;
  /** `manual` is the "Check for update" row: it skips the once-an-hour rule. Never reloads the app. */
  check: (manual: boolean) => Promise<UpdateState>;
}

export function createUpdateChecker(native: UpdateNative, now: () => number = Date.now): UpdateChecker {
  let state: UpdateState = 'idle';
  let lastCheckAt: number | null = null;
  const listeners = new Set<() => void>();

  function set(next: UpdateState): UpdateState {
    state = next;
    for (const listener of listeners) listener();
    return next;
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async check(manual) {
      // A downloaded update stays "ready" until the restart; one check runs at a time.
      if (state === 'checking' || state === 'ready') return state;
      if (!manual && !shouldCheckForUpdate(lastCheckAt, now())) return state;
      lastCheckAt = now();
      set('checking');
      try {
        if (!(await native.isEnabled())) return set('idle');
        if (!(await native.check())) return set('latest');
        return set((await native.fetch()) ? 'ready' : 'latest');
      } catch {
        return set('failed');
      }
    },
  };
}
