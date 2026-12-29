import { describe, expect, it } from 'vitest';
import { nextCover, START_WATCHDOG_MS, type CoverState } from './start-cover';

const loading: CoverState = { phase: 'loading', error: null };

describe('start-up cover (APK 0.2.1)', () => {
  it('goes away on web_ready, and load_end is the fallback', () => {
    expect(nextCover(loading, 'web_ready')).toEqual({ phase: 'ready', error: null });
    expect(nextCover(loading, 'load_end')).toEqual({ phase: 'ready', error: null });
  });

  it('shows the error cover when nothing comes in time, and goes away if the page finishes later', () => {
    expect(START_WATCHDOG_MS).toBe(25_000);
    const slow = nextCover(loading, 'timeout');
    expect(slow).toEqual({ phase: 'error', error: 'timeout' });
    expect(nextCover(slow, 'web_ready').phase).toBe('ready');
    expect(nextCover(slow, 'load_end').phase).toBe('ready');
  });

  it('the watchdog does nothing once the page is ready, and Try again starts a new wait', () => {
    const ready: CoverState = { phase: 'ready', error: null };
    expect(nextCover(ready, 'timeout')).toBe(ready);
    expect(nextCover({ phase: 'error', error: 'timeout' }, 'retry')).toEqual(loading);
  });

  it('a real load error stays through onLoadEnd until Try again', () => {
    const failed = nextCover(loading, 'load_failed');
    expect(nextCover(failed, 'load_end')).toBe(failed);
    expect(nextCover(failed, 'retry')).toEqual(loading);
  });

  it('booting becomes loading once, and never undoes a later phase', () => {
    expect(nextCover({ phase: 'booting', error: null }, 'token_read')).toEqual(loading);
    const ready: CoverState = { phase: 'ready', error: null };
    expect(nextCover(ready, 'token_read')).toBe(ready);
  });
});
