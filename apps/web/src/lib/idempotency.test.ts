import { ApiError } from '@pulikkal/shared';
import { describe, expect, it, vi } from 'vitest';
import { type IdempotencyKeys, sendWithKey } from './idempotency';

/** Records the key of each send and answers with the given outcome. */
function recorder() {
  const sent: string[] = [];
  return {
    sent,
    send:
      (outcome: 'ok' | 'no-answer' | 'server-error') =>
      async (key: string): Promise<string> => {
        sent.push(key);
        if (outcome === 'no-answer') throw new TypeError('Failed to fetch');
        if (outcome === 'server-error') {
          throw new ApiError({ status: 500, code: 'INTERNAL', message: 'Something went wrong.' });
        }
        return 'done';
      },
  };
}

describe('sendWithKey (docs/05 section 1)', () => {
  it('makes one key at the first send and keeps it when the request got no answer', async () => {
    const keys: IdempotencyKeys = new Map();
    const r = recorder();

    await expect(sendWithKey(keys, 'submit', r.send('no-answer'))).rejects.toThrow(
      'Failed to fetch',
    );
    await expect(sendWithKey(keys, 'submit', r.send('ok'))).resolves.toBe('done');

    expect(r.sent).toHaveLength(2);
    expect(r.sent[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(r.sent[1]).toBe(r.sent[0]);
  });

  it('uses a new key after a server error answer', async () => {
    const keys: IdempotencyKeys = new Map();
    const r = recorder();

    await expect(sendWithKey(keys, 'submit', r.send('server-error'))).rejects.toBeInstanceOf(
      ApiError,
    );
    await sendWithKey(keys, 'submit', r.send('ok'));

    expect(r.sent[1]).not.toBe(r.sent[0]);
  });

  it('uses a new key after a success', async () => {
    const keys: IdempotencyKeys = new Map();
    const r = recorder();

    await sendWithKey(keys, 'submit', r.send('ok'));
    await sendWithKey(keys, 'submit', r.send('ok'));

    expect(r.sent[1]).not.toBe(r.sent[0]);
  });

  it('keeps a separate key for each action', async () => {
    const keys: IdempotencyKeys = new Map();
    const r = recorder();

    await expect(sendWithKey(keys, 'remind:1', r.send('no-answer'))).rejects.toThrow();
    await expect(sendWithKey(keys, 'remind:2', r.send('no-answer'))).rejects.toThrow();

    expect(r.sent[0]).not.toBe(r.sent[1]);
  });

  it('keeps the key for a retry only until maxAgeMs has passed (the 2 minutes of "+1 class")', async () => {
    const keys: IdempotencyKeys = new Map();
    const r = recorder();
    const now = vi.spyOn(Date, 'now');
    try {
      now.mockReturnValue(1_000_000);
      await expect(
        sendWithKey(keys, 'plusOne:2', r.send('no-answer'), { maxAgeMs: 120_000 }),
      ).rejects.toThrow();
      now.mockReturnValue(1_000_000 + 119_999);
      await expect(
        sendWithKey(keys, 'plusOne:2', r.send('no-answer'), { maxAgeMs: 120_000 }),
      ).rejects.toThrow();
      now.mockReturnValue(1_000_000 + 120_000 + 119_999);
      await sendWithKey(keys, 'plusOne:2', r.send('ok'), { maxAgeMs: 120_000 });

      expect(r.sent[1]).toBe(r.sent[0]);
      expect(r.sent[2]).not.toBe(r.sent[0]);
    } finally {
      now.mockRestore();
    }
  });
});
