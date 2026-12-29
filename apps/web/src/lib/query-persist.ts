import type { QueryClient, QueryKey } from '@tanstack/react-query';

/**
 * D-130: the first screens are shown from the copy kept on this device, and refreshed from the server a
 * moment later, so a person who is signed in never waits at a loading screen.
 *
 * Only who the person is (`me`) and the home screens' figures are kept: the Super Admin overview, the
 * branch dashboard and its alerts. Students, phone numbers and payments are never written here. The copy
 * of a query goes when the query is removed, and `queryClient.clear()` (sign-out, switching branch) removes
 * all of them. A server that says "not signed in" ends the session in the usual way (guards.tsx).
 */
const STORAGE_KEY = 'pm.qc.v1';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

interface Saved {
  key: QueryKey;
  data: unknown;
  at: number;
}

export function isPersistedKey(key: QueryKey): boolean {
  const [a, b, c] = key;
  if (a === 'me') return key.length === 1;
  if (a === 'admin') return b === 'overview';
  if (a === 'b') return typeof b === 'string' && (c === 'dashboard' || c === 'alerts');
  return false;
}

function read(): Record<string, Saved> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, Saved>) : {};
  } catch {
    return {};
  }
}

function write(all: Record<string, Saved>): void {
  try {
    if (Object.keys(all).length === 0) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Storage may be full or blocked; the app simply loads as before.
  }
}

/** Puts the kept copies in the query cache (marked with the time they were saved) and starts keeping new ones. */
export function persistQueries(queryClient: QueryClient, now: () => number = Date.now): void {
  const all = read();
  for (const [id, saved] of Object.entries(all)) {
    if (!saved || !Array.isArray(saved.key) || !isPersistedKey(saved.key) || now() - saved.at > MAX_AGE_MS) {
      delete all[id];
      continue;
    }
    queryClient.setQueryData(saved.key, saved.data, { updatedAt: saved.at });
  }
  write(all);
  // The person's role or switches may have changed since: ask again the first time the app needs them.
  void queryClient.invalidateQueries({ queryKey: ['me'], refetchType: 'none' });

  queryClient.getQueryCache().subscribe((event) => {
    const { query } = event;
    if (!isPersistedKey(query.queryKey)) return;
    const id = JSON.stringify(query.queryKey);
    if (event.type === 'removed') {
      const current = read();
      if (id in current) {
        delete current[id];
        write(current);
      }
    } else if (event.type === 'updated' && event.action.type === 'success' && query.state.data !== undefined) {
      const current = read();
      current[id] = { key: query.queryKey, data: query.state.data, at: now() };
      write(current);
    }
  });
}
