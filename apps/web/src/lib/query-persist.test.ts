import { QueryClient } from '@tanstack/react-query';
import { beforeEach, describe, expect, it } from 'vitest';
import { isPersistedKey, persistQueries } from './query-persist';

const STORE = 'pm.qc.v1';

describe('query-persist (D-130)', () => {
  beforeEach(() => window.localStorage.clear());

  it('keeps only who the person is and the home screens', () => {
    expect(isPersistedKey(['me'])).toBe(true);
    expect(isPersistedKey(['admin', 'overview', '2026-12'])).toBe(true);
    expect(isPersistedKey(['b', 'pulikkal', 'dashboard', '2026-12'])).toBe(true);
    expect(isPersistedKey(['b', 'pulikkal', 'alerts'])).toBe(true);
    expect(isPersistedKey(['b', 'pulikkal', 'students'])).toBe(false);
    expect(isPersistedKey(['b', 'pulikkal', 'payments', 1])).toBe(false);
    expect(isPersistedKey(['public', 'branch', 'pulikkal'])).toBe(false);
  });

  it('saves a success, brings it back after a restart, and forgets it when the cache is cleared', () => {
    const first = new QueryClient();
    persistQueries(first);
    first.setQueryData(['me'], { user: { id: 1 } });
    first.setQueryData(['b', 'pulikkal', 'students'], [{ name: 'never kept' }]);
    expect(Object.keys(JSON.parse(window.localStorage.getItem(STORE)!))).toEqual(['["me"]']);

    const second = new QueryClient();
    persistQueries(second);
    expect(second.getQueryData(['me'])).toEqual({ user: { id: 1 } });
    expect(second.getQueryData(['b', 'pulikkal', 'students'])).toBeUndefined();

    second.clear();
    expect(window.localStorage.getItem(STORE)).toBeNull();
  });

  it('drops a copy older than seven days and ignores a damaged store', () => {
    window.localStorage.setItem(
      STORE,
      JSON.stringify({ '["me"]': { key: ['me'], data: { old: true }, at: Date.now() - 8 * 24 * 3600 * 1000 } }),
    );
    const client = new QueryClient();
    persistQueries(client);
    expect(client.getQueryData(['me'])).toBeUndefined();

    window.localStorage.setItem(STORE, '{not json');
    expect(() => persistQueries(new QueryClient())).not.toThrow();
  });
});
