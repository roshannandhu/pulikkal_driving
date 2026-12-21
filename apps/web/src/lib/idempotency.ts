import { ApiError } from '@pulikkal/shared';
import { useCallback, useRef, useState } from 'react';

/**
 * Generates a UUID v4 idempotency key (docs/09 §2, docs/05 §1).
 * Uses crypto.randomUUID() when available with a RFC 4122 v4 fallback.
 */
export function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export interface RetryOptions {
  delayMs?: number;
  maxRetries?: number;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Repeats an idempotent call with the same key on 409 IDEMPOTENCY_CONFLICT
 * up to 3 times with a 1 s delay (docs/09 §2.3).
 */
export async function withIdempotencyRetry<T>(
  fn: () => Promise<T>,
  options?: RetryOptions,
): Promise<T> {
  const maxRetries = options?.maxRetries ?? 3;
  const delayMs = options?.delayMs ?? 1000;

  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'IDEMPOTENCY_CONFLICT' && attempt < maxRetries) {
        attempt += 1;
        await wait(delayMs);
        continue;
      }
      throw err;
    }
  }
}

/** Keys that still wait for an answer, by action (for example "submit" or "remind:12"). */
export type IdempotencyKeys = Map<string, { key: string; madeAt: number }>;

/**
 * Sends one request with the key of its action (docs/05 section 1). The key is made at the first send.
 * It is sent again only when the request got no answer (a network failure or a time-out). After any
 * answer from the server, success or error, the key is dropped and the next send gets a new one.
 * `maxAgeMs` limits how long a key waits for a retry (the "+1 class" tap keeps it 2 minutes, docs/09
 * SCR-MY-STUDENTS). Clear the store when a form opens.
 */
export async function sendWithKey<T>(
  keys: IdempotencyKeys,
  action: string,
  send: (key: string) => Promise<T>,
  options: { maxAgeMs?: number } = {},
): Promise<T> {
  let entry = keys.get(action);
  const expired =
    entry !== undefined &&
    options.maxAgeMs !== undefined &&
    Date.now() - entry.madeAt >= options.maxAgeMs;
  if (entry === undefined || expired) {
    entry = { key: createIdempotencyKey(), madeAt: Date.now() };
    keys.set(action, entry);
  }
  const { key } = entry;
  try {
    const result = await send(key);
    keys.delete(action);
    return result;
  } catch (err) {
    if (err instanceof ApiError) keys.delete(action);
    throw err;
  }
}

/**
 * Manages one idempotency key per form open or tap.
 * Keeps the same key when a request gets no server answer; rotates after any server answer.
 */
export function useIdempotencyKey() {
  const [key, setKey] = useState<string>(() => createIdempotencyKey());
  const keyRef = useRef(key);
  keyRef.current = key;

  const rotate = useCallback(() => {
    const next = createIdempotencyKey();
    keyRef.current = next;
    setKey(next);
    return next;
  }, []);

  const rotateAfterServerResponse = useCallback(() => {
    return rotate();
  }, [rotate]);

  return {
    key,
    getKey: () => keyRef.current,
    rotate,
    rotateAfterServerResponse,
  };
}
