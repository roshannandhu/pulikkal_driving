import { ApiError } from '@pulikkal/shared';
import { describe, expect, it, vi } from 'vitest';
import { sendWithActionKey, type ActionKeyMap } from './action-key';

let currentBranch: string | null = 'pulikkal';
vi.mock('../session', () => ({ getCurrentBranchSlug: () => currentBranch }));

vi.mock('expo-crypto', () => {
  let made = 0;
  return { randomUUID: () => `key-${++made}` };
});

// What the server answers to one submission.
type Answer = 'ok' | 'offline' | 'server' | 'refused' | 'timeout';

// One submission. Returns the key the request carried.
async function submit(map: ActionKeyMap, body: unknown, answer: Answer): Promise<string> {
  let used = '';
  await sendWithActionKey(map, 'save', body, async ({ idempotencyKey }) => {
    used = idempotencyKey;
    if (answer === 'offline') throw new TypeError('Network request failed');
    if (answer === 'server') {
      throw new ApiError({ status: 500, code: 'INTERNAL', message: 'Server error' });
    }
    if (answer === 'refused') {
      throw new ApiError({ status: 422, code: 'VALIDATION', message: 'Invalid' });
    }
    if (answer === 'timeout') {
      // The client labels a 408 without an error body as INTERNAL (client.ts fallback).
      throw new ApiError({ status: 408, code: 'INTERNAL', message: 'Request timed out' });
    }
    return 'ok';
  }).catch(() => undefined);
  return used;
}

// Whether the same body, sent again after this answer, carries the same key.
const outcomes: [string, Answer, boolean][] = [
  ['no answer (network error) keeps the key', 'offline', true],
  ['a 5xx keeps the key', 'server', true],
  ['a 408 Request Timeout keeps the key (D-084)', 'timeout', true],
  ['a 4xx drops the key', 'refused', false],
  ['a success drops the key', 'ok', false],
];

describe('action key (D-082, D-084)', () => {
  it.each(outcomes)('%s', async (_name, answer, kept) => {
    const map: ActionKeyMap = new Map();
    const first = await submit(map, { count: 2 }, answer);
    const next = await submit(map, { count: 2 }, 'ok');
    expect(next === first).toBe(kept);
  });

  it('keeps the key when a 409 IDEMPOTENCY_CONFLICT outlives the repeats', async () => {
    vi.useFakeTimers();
    try {
      const map: ActionKeyMap = new Map();
      const sent: string[] = [];
      const pending = sendWithActionKey(map, 'save', { count: 2 }, async ({ idempotencyKey }) => {
        sent.push(idempotencyKey);
        throw new ApiError({
          status: 409,
          code: 'IDEMPOTENCY_CONFLICT',
          message: 'Still processing',
        });
      }).catch((err: unknown) => err);
      await vi.runAllTimersAsync();
      expect(await pending).toBeInstanceOf(ApiError);
      // The first send and the three automatic repeats all carry one key.
      expect(sent).toHaveLength(4);
      expect(new Set(sent).size).toBe(1);
      expect(await submit(map, { count: 2 }, 'ok')).toBe(sent[0]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('every repeat carries the branch the action started in', async () => {
    vi.useFakeTimers();
    currentBranch = 'pulikkal';
    try {
      const branches: (string | null)[] = [];
      const pending = sendWithActionKey(new Map(), 'save', { count: 2 }, async ({ branch }) => {
        branches.push(branch);
        // The Super Admin switches branch while the first answer is still a conflict.
        currentBranch = 'branch-2';
        if (branches.length < 3) {
          throw new ApiError({ status: 409, code: 'IDEMPOTENCY_CONFLICT', message: 'Still processing' });
        }
        return 'ok';
      });
      await vi.runAllTimersAsync();
      expect(await pending).toBe('ok');
      expect(branches).toEqual(['pulikkal', 'pulikkal', 'pulikkal']);
    } finally {
      currentBranch = 'pulikkal';
      vi.useRealTimers();
    }
  });

  it('gives a changed body a new key', async () => {
    const map: ActionKeyMap = new Map();
    const first = await submit(map, { count: 2 }, 'offline');
    expect(await submit(map, { count: 3 }, 'ok')).not.toBe(first);
  });

  it('A to B to A reuses the key A got first, even when B succeeds', async () => {
    const map: ActionKeyMap = new Map();
    const first = await submit(map, { count: 2 }, 'offline');
    await submit(map, { count: 3 }, 'ok');
    expect(await submit(map, { count: 2 }, 'ok')).toBe(first);
  });

  it('ignores the order of the keys in the body', async () => {
    const map: ActionKeyMap = new Map();
    const first = await submit(map, { action: 'complete', class_date: '2026-12-21' }, 'offline');
    expect(await submit(map, { class_date: '2026-12-21', action: 'complete' }, 'ok')).toBe(first);
  });
});
