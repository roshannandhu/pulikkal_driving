import { ApiError } from '@pulikkal/shared';
import { describe, expect, it } from 'vitest';
import { type IdempotencyKeys, sendWithKey } from './idempotency';

type Outcome = 'ok' | 'no-answer' | 'server-error' | 'conflict' | 'refused' | 'timeout';

/** Records the key of each send and answers with the given outcome. */
function recorder() {
  const sent: string[] = [];
  return {
    sent,
    send:
      (outcome: Outcome) =>
      async (key: string): Promise<string> => {
        sent.push(key);
        if (outcome === 'no-answer') throw new TypeError('Failed to fetch');
        if (outcome === 'server-error') {
          throw new ApiError({ status: 500, code: 'INTERNAL', message: 'Something went wrong.' });
        }
        if (outcome === 'conflict') {
          throw new ApiError({ status: 409, code: 'IDEMPOTENCY_CONFLICT', message: 'Still saving.' });
        }
        if (outcome === 'refused') {
          throw new ApiError({ status: 400, code: 'VALIDATION', message: 'Check the amount.' });
        }
        if (outcome === 'timeout') {
          throw new ApiError({
            status: 408,
            code: 'REQUEST_TIMEOUT',
            message: 'The request timed out.',
          });
        }
        return 'done';
      },
  };
}

const BODY = { amount_paise: 50_000 };

describe('sendWithKey (docs/05 section 1, D-082, D-084)', () => {
  it('makes one key at the first send and keeps it when the request got no answer', async () => {
    const keys: IdempotencyKeys = new Map();
    const r = recorder();

    await expect(sendWithKey(keys, 'submit', BODY, r.send('no-answer'))).rejects.toThrow(
      'Failed to fetch',
    );
    await expect(sendWithKey(keys, 'submit', BODY, r.send('ok'))).resolves.toBe('done');

    expect(r.sent).toHaveLength(2);
    expect(r.sent[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(r.sent[1]).toBe(r.sent[0]);
  });

  it('keeps the key after a server error (5xx), so the retry sends the same key', async () => {
    const keys: IdempotencyKeys = new Map();
    const r = recorder();

    await expect(sendWithKey(keys, 'submit', BODY, r.send('server-error'))).rejects.toBeInstanceOf(
      ApiError,
    );
    await sendWithKey(keys, 'submit', BODY, r.send('ok'));

    expect(r.sent[1]).toBe(r.sent[0]);
  });

  it('keeps the key after a 409 IDEMPOTENCY_CONFLICT, so the retry sends the same key', async () => {
    const keys: IdempotencyKeys = new Map();
    const r = recorder();

    await expect(sendWithKey(keys, 'submit', BODY, r.send('conflict'))).rejects.toBeInstanceOf(
      ApiError,
    );
    await sendWithKey(keys, 'submit', BODY, r.send('ok'));

    expect(r.sent[1]).toBe(r.sent[0]);
  });

  it('keeps the key after a 408 Request Timeout, so the next submission of the same body sends it', async () => {
    const keys: IdempotencyKeys = new Map();
    const r = recorder();

    await expect(sendWithKey(keys, 'submit', BODY, r.send('timeout'))).rejects.toBeInstanceOf(
      ApiError,
    );
    await sendWithKey(keys, 'submit', BODY, r.send('ok'));

    expect(r.sent[1]).toBe(r.sent[0]);
  });

  it('drops the key after a 4xx refusal other than 408 and 409, so the next submission gets a new key', async () => {
    const keys: IdempotencyKeys = new Map();
    const r = recorder();

    await expect(sendWithKey(keys, 'submit', BODY, r.send('refused'))).rejects.toBeInstanceOf(
      ApiError,
    );
    await sendWithKey(keys, 'submit', BODY, r.send('ok'));

    expect(r.sent[1]).not.toBe(r.sent[0]);
  });

  it('uses a new key after a success', async () => {
    const keys: IdempotencyKeys = new Map();
    const r = recorder();

    await sendWithKey(keys, 'submit', BODY, r.send('ok'));
    await sendWithKey(keys, 'submit', BODY, r.send('ok'));

    expect(r.sent[1]).not.toBe(r.sent[0]);
  });

  it('keeps a separate key for each action', async () => {
    const keys: IdempotencyKeys = new Map();
    const r = recorder();

    await expect(sendWithKey(keys, 'remind:1', BODY, r.send('no-answer'))).rejects.toThrow();
    await expect(sendWithKey(keys, 'remind:2', BODY, r.send('no-answer'))).rejects.toThrow();

    expect(r.sent[0]).not.toBe(r.sent[1]);
  });

  it('(a) sends the same key again after no answer when the body is the same, whatever the key order', async () => {
    const keys: IdempotencyKeys = new Map();
    const r = recorder();

    await expect(
      sendWithKey(keys, 'collect', { amount_paise: 50_000, meta: { b: 1, a: 2 } }, r.send('no-answer')),
    ).rejects.toThrow('Failed to fetch');
    await sendWithKey(keys, 'collect', { meta: { a: 2, b: 1 }, amount_paise: 50_000 }, r.send('ok'));

    expect(r.sent[1]).toBe(r.sent[0]);
  });

  it('(b) uses a new key for a changed body, and the first body keeps its own key', async () => {
    const keys: IdempotencyKeys = new Map();
    const r = recorder();

    await expect(
      sendWithKey(keys, 'collect', { amount_paise: 50_000 }, r.send('no-answer')),
    ).rejects.toThrow();
    await expect(
      sendWithKey(keys, 'collect', { amount_paise: 30_000 }, r.send('no-answer')),
    ).rejects.toThrow();
    await sendWithKey(keys, 'collect', { amount_paise: 30_000 }, r.send('ok'));

    expect(r.sent[1]).not.toBe(r.sent[0]);
    expect(r.sent[2]).toBe(r.sent[1]);
  });

  it('A → B → A reuses the key that A got first', async () => {
    const keys: IdempotencyKeys = new Map();
    const r = recorder();
    const a = { amount_paise: 50_000 };
    const b = { amount_paise: 30_000 };

    await expect(sendWithKey(keys, 'collect:2', a, r.send('no-answer'))).rejects.toThrow();
    await expect(sendWithKey(keys, 'collect:2', b, r.send('no-answer'))).rejects.toThrow();
    await sendWithKey(keys, 'collect:2', a, r.send('ok'));

    expect(r.sent[1]).not.toBe(r.sent[0]);
    expect(r.sent[2]).toBe(r.sent[0]);
  });

  it('(c) uses a new key after a success, and keeps the key after a server error', async () => {
    const keys: IdempotencyKeys = new Map();
    const r = recorder();

    await sendWithKey(keys, 'collect', BODY, r.send('ok'));
    await expect(sendWithKey(keys, 'collect', BODY, r.send('server-error'))).rejects.toBeInstanceOf(
      ApiError,
    );
    await sendWithKey(keys, 'collect', BODY, r.send('ok'));

    expect(r.sent[1]).not.toBe(r.sent[0]);
    expect(r.sent[2]).toBe(r.sent[1]);
  });
});
