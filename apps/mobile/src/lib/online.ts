import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

interface OnlineSnapshot {
  isOffline: boolean;
  isServiceLimit: boolean;
  lastUpdatedAt: Date | null;
}

let snapshot: OnlineSnapshot = {
  isOffline: false,
  isServiceLimit: false,
  lastUpdatedAt: null,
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

export const onlineState = {
  getSnapshot: () => snapshot,

  markOffline() {
    if (snapshot.isOffline) return;
    snapshot = { ...snapshot, isOffline: true };
    emit();
  },

  markOnline() {
    const wasOffline = snapshot.isOffline;
    snapshot = { ...snapshot, isOffline: false, lastUpdatedAt: new Date() };
    emit();
    return wasOffline;
  },

  markUpdatedNow() {
    snapshot = { ...snapshot, lastUpdatedAt: new Date() };
    emit();
  },

  markServiceLimit() {
    if (snapshot.isServiceLimit) return;
    snapshot = { ...snapshot, isServiceLimit: true };
    emit();
  },

  resetServiceLimit() {
    if (!snapshot.isServiceLimit) return;
    snapshot = { ...snapshot, isServiceLimit: false };
    emit();
  },
};

export function useIsOffline(): boolean {
  return useSyncExternalStore(subscribe, () => snapshot.isOffline);
}

export function useIsServiceLimit(): boolean {
  return useSyncExternalStore(subscribe, () => snapshot.isServiceLimit);
}

export function useLastUpdatedText(): string | null {
  const dt = useSyncExternalStore(subscribe, () => snapshot.lastUpdatedAt);
  if (!dt) return null;
  const h = dt.getHours();
  const m = String(dt.getMinutes()).padStart(2, '0');
  const ampm = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `Last updated ${h12}:${m} ${ampm}`;
}

/**
 * Polls EP-AUTH-06 every 10 seconds while offline and whenever the app returns
 * to the foreground (docs/10 §8). First success clears offline and triggers refetch.
 */
export function useOnlineMonitor(checkHealth: () => Promise<unknown>, onRecovered: () => void) {
  const isOffline = useIsOffline();

  useEffect(() => {
    const runCheck = () => {
      void checkHealth()
        .then(() => {
          const recovered = onlineState.markOnline();
          if (recovered) {
            onRecovered();
          }
        })
        .catch(() => {
          onlineState.markOffline();
        });
    };

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        runCheck();
      }
    });

    const interval = isOffline ? setInterval(runCheck, 10_000) : null;

    return () => {
      sub.remove();
      if (interval) clearInterval(interval);
    };
  }, [isOffline, checkHealth, onRecovered]);
}
