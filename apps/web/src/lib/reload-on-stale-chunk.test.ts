import { describe, expect, it, vi } from 'vitest';
import { reloadOnStaleChunk } from './reload-on-stale-chunk';

function fakeWindow(stored: string | null = null) {
  const store = new Map<string, string>();
  if (stored !== null) store.set('pm.stale-chunk-reload', stored);
  const events = new EventTarget();
  const reload = vi.fn();
  const target = Object.assign(events, {
    sessionStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    },
    location: { reload },
  });
  return { target, reload };
}
const fire = (target: EventTarget) => {
  const event = new Event('vite:preloadError', { cancelable: true });
  target.dispatchEvent(event);
  return event;
};

describe('reloadOnStaleChunk (an open page after a web update)', () => {
  it('reloads once and swallows the error', () => {
    const { target, reload } = fakeWindow();
    reloadOnStaleChunk(target);
    const event = fire(target);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
  });

  it('does not loop: a second error within 30 seconds is left to show', () => {
    const { target, reload } = fakeWindow();
    reloadOnStaleChunk(target);
    fire(target);
    const second = fire(target);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(second.defaultPrevented).toBe(false);
  });

  it('reloads again for a later update', () => {
    const { target, reload } = fakeWindow(String(Date.now() - 31_000));
    reloadOnStaleChunk(target);
    fire(target);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
