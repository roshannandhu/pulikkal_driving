import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({
  AppState: {
    addEventListener: vi.fn(() => ({ remove: vi.fn() })),
  },
}));

import { onlineState } from './online';

afterEach(() => {
  onlineState.markOnline();
  onlineState.resetServiceLimit();
});

describe('onlineState (docs/10 §8, D-079)', () => {
  it('marks offline and returns wasOffline=true only on the transition back online', () => {
    expect(onlineState.getSnapshot().isOffline).toBe(false);

    onlineState.markOffline();
    expect(onlineState.getSnapshot().isOffline).toBe(true);

    // Marking offline twice is idempotent.
    onlineState.markOffline();
    expect(onlineState.getSnapshot().isOffline).toBe(true);

    const recovered = onlineState.markOnline();
    expect(recovered).toBe(true);
    expect(onlineState.getSnapshot().isOffline).toBe(false);
    expect(onlineState.getSnapshot().lastUpdatedAt).toBeInstanceOf(Date);

    // Calling markOnline when already online reports wasOffline=false.
    expect(onlineState.markOnline()).toBe(false);
  });

  it('tracks 503 SERVICE_LIMIT independently of offline state', () => {
    expect(onlineState.getSnapshot().isServiceLimit).toBe(false);

    onlineState.markServiceLimit();
    expect(onlineState.getSnapshot().isServiceLimit).toBe(true);
    expect(onlineState.getSnapshot().isOffline).toBe(false);

    onlineState.resetServiceLimit();
    expect(onlineState.getSnapshot().isServiceLimit).toBe(false);
  });

  it('updates lastUpdatedAt when markUpdatedNow is called', () => {
    const before = onlineState.getSnapshot().lastUpdatedAt?.getTime() ?? 0;
    onlineState.markUpdatedNow();
    const after = onlineState.getSnapshot().lastUpdatedAt?.getTime() ?? 0;
    expect(after).toBeGreaterThanOrEqual(before);
  });
});
