import { describe, expect, it, vi } from 'vitest';
import { preloadRouteChunks } from './preload-routes';

describe('preloadRouteChunks (D-135)', () => {
  it('starts every lazy page of the tree once, and a failing one does not stop the rest', async () => {
    const a = vi.fn(async () => ({}));
    const b = vi.fn(async () => {
      throw new Error('offline');
    });
    const c = vi.fn(async () => ({}));
    const started = preloadRouteChunks([
      { lazy: a, children: [{ lazy: b }, { children: [{ lazy: c }, {}] }] },
      { lazy: undefined },
    ]);
    await Promise.resolve();
    await Promise.resolve();
    expect(started).toBe(3);
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
    expect(c).toHaveBeenCalledTimes(1);
  });
});
