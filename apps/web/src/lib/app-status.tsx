import { useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect, useSyncExternalStore } from 'react';
import { ServiceLimitScreen } from '../features/errors/components/ServiceLimitScreen';
import { toast } from '../components/ui/Toast';

interface AppStatusSnapshot {
  isOffline: boolean;
  isServiceLimit: boolean;
}

let snapshot: AppStatusSnapshot = {
  isOffline: typeof navigator !== 'undefined' && navigator.onLine === false,
  isServiceLimit: false,
};

const listeners = new Set<() => void>();
let onlineRecoveryHandler: (() => void) | null = null;
let unauthenticatedHandler: (() => void) | null = null;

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

function getSnapshot(): AppStatusSnapshot {
  return snapshot;
}

export const appStatus = {
  getSnapshot,

  markOffline() {
    if (snapshot.isOffline) return;
    snapshot = { ...snapshot, isOffline: true };
    emit();
  },

  markOnline(options?: { silent?: boolean }) {
    if (!snapshot.isOffline) return;
    snapshot = { ...snapshot, isOffline: false };
    emit();
    if (!options?.silent) {
      toast.success('Back online.');
    }
    onlineRecoveryHandler?.();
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

  setOnlineRecoveryHandler(handler: (() => void) | null) {
    onlineRecoveryHandler = handler;
  },

  setUnauthenticatedHandler(handler: (() => void) | null) {
    unauthenticatedHandler = handler;
  },

  notifyUnauthenticated() {
    unauthenticatedHandler?.();
  },

  resetForTests(initialOffline = false) {
    snapshot = {
      isOffline: initialOffline,
      isServiceLimit: false,
    };
    emit();
  },
};

export function useIsOffline(): boolean {
  return useSyncExternalStore(subscribe, () => getSnapshot().isOffline, () => false);
}

export function useIsServiceLimit(): boolean {
  return useSyncExternalStore(subscribe, () => getSnapshot().isServiceLimit, () => false);
}

/**
 * Wires browser online/offline events, query refetch on recovery,
 * and swaps the whole app for SCR-ERROR daily-limit screen on SERVICE_LIMIT.
 */
export function AppStatusBridge({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const isServiceLimit = useIsServiceLimit();

  useEffect(() => {
    appStatus.setOnlineRecoveryHandler(() => {
      void queryClient.invalidateQueries();
    });

    const handleOffline = () => appStatus.markOffline();
    const handleOnline = () => appStatus.markOnline();

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
      appStatus.setOnlineRecoveryHandler(null);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [queryClient]);

  if (isServiceLimit) {
    return <ServiceLimitScreen />;
  }

  return <>{children}</>;
}
