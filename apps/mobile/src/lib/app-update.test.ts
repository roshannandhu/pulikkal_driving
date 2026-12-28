import { describe, expect, it, vi } from 'vitest';
import {
  createUpdateChecker,
  shouldCheckForUpdate,
  UPDATE_CHECK_INTERVAL_MS,
  UPDATE_STATE_TEXT,
  type UpdateNative,
} from './app-update';

function nativeOf(over: Partial<UpdateNative> = {}) {
  return {
    isEnabled: vi.fn(async () => true),
    check: vi.fn(async () => false),
    fetch: vi.fn(async () => true),
    ...over,
  };
}

describe('app update (D-118)', () => {
  it('checks at most once an hour', () => {
    expect(shouldCheckForUpdate(null, 0)).toBe(true);
    expect(shouldCheckForUpdate(1000, 1000 + UPDATE_CHECK_INTERVAL_MS - 1)).toBe(false);
    expect(shouldCheckForUpdate(1000, 1000 + UPDATE_CHECK_INTERVAL_MS)).toBe(true);
  });

  it('has the screen texts of the brief', () => {
    expect(UPDATE_STATE_TEXT).toEqual({
      idle: null,
      checking: 'Checking…',
      latest: 'You have the latest version.',
      ready: 'Update ready. Restart to use it.',
      failed: 'Could not check. Try again.',
    });
  });

  it('no update: checking, then latest', async () => {
    const native = nativeOf();
    const checker = createUpdateChecker(native, () => 0);
    const seen: string[] = [];
    checker.subscribe(() => seen.push(checker.getState()));
    expect(await checker.check(false)).toBe('latest');
    expect(seen).toEqual(['checking', 'latest']);
    expect(native.fetch).not.toHaveBeenCalled();
  });

  it('an update is downloaded and waits: ready, and nothing checks again', async () => {
    const native = nativeOf({ check: vi.fn(async () => true) });
    const checker = createUpdateChecker(native, () => 0);
    expect(await checker.check(false)).toBe('ready');
    expect(await checker.check(true)).toBe('ready');
    expect(native.check).toHaveBeenCalledTimes(1);
  });

  it('a download that brings nothing new is latest', async () => {
    const native = nativeOf({ check: vi.fn(async () => true), fetch: vi.fn(async () => false) });
    expect(await createUpdateChecker(native, () => 0).check(false)).toBe('latest');
  });

  it('a failed check is failed, and a manual check may try again at once', async () => {
    const check = vi.fn<() => Promise<boolean>>().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(false);
    const checker = createUpdateChecker(nativeOf({ check }), () => 0);
    expect(await checker.check(false)).toBe('failed');
    expect(await checker.check(true)).toBe('latest');
  });

  it('an automatic check inside the hour is skipped; a manual one is not', async () => {
    let now = 0;
    const native = nativeOf();
    const checker = createUpdateChecker(native, () => now);
    await checker.check(false);
    now = UPDATE_CHECK_INTERVAL_MS - 1;
    await checker.check(false);
    expect(native.check).toHaveBeenCalledTimes(1);
    await checker.check(true);
    expect(native.check).toHaveBeenCalledTimes(2);
    now += UPDATE_CHECK_INTERVAL_MS;
    await checker.check(false);
    expect(native.check).toHaveBeenCalledTimes(3);
  });

  it('a second check while one runs does not start another', async () => {
    let release: (value: boolean) => void = () => {};
    const check = vi.fn(() => new Promise<boolean>((resolve) => (release = resolve)));
    const checker = createUpdateChecker(nativeOf({ check }), () => 0);
    const first = checker.check(true);
    await Promise.resolve();
    expect(await checker.check(true)).toBe('checking');
    release(false);
    expect(await first).toBe('latest');
    expect(check).toHaveBeenCalledTimes(1);
  });

  it('updates switched off (no project ID, development build): stays idle, never checks', async () => {
    const native = nativeOf({ isEnabled: vi.fn(async () => false) });
    expect(await createUpdateChecker(native, () => 0).check(true)).toBe('idle');
    expect(native.check).not.toHaveBeenCalled();
  });
});
