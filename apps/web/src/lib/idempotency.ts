import { ApiError } from '@pulikkal/shared';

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

/**
 * The Idempotency-Key of each request that has no definite answer yet, keyed by the action and the
 * body text (docs/05 section 1, D-084). Create it once with `useRef(new Map())` in an owner that stays
 * mounted (a page, or AppShell), so the key survives closing and reopening a dialog.
 */
export type IdempotencyKeys = Map<string, string>;

/** JSON with object keys in sorted order, so the same body always gives the same text. */
function stableStringify(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) => {
    if (v === null || typeof v !== 'object' || Array.isArray(v)) return v;
    const record = v as Record<string, unknown>;
    return Object.fromEntries(Object.keys(record).sort().map((k) => [k, record[k]]));
  });
}

/**
 * Sends one request with the key of its action and body (docs/05 section 1, D-082, D-084).
 * - The key is made at the first send of a body and kept for that body until a definite answer, also
 *   when the form is closed and opened again. A changed body gets its own key. A body that changes
 *   back to an earlier one before any answer reuses the key it got first.
 * - It is dropped only on a success, or on a 4xx answer other than 408 and IDEMPOTENCY_CONFLICT.
 *   A 5xx, a 408 Request Timeout, a 409 IDEMPOTENCY_CONFLICT and a network error keep it.
 * The action names the entity (for example "collect:12"), because the body may not.
 */
export async function sendWithKey<T>(
  keys: IdempotencyKeys,
  action: string,
  body: unknown,
  send: (key: string) => Promise<T>,
): Promise<T> {
  const id = JSON.stringify([action, stableStringify(body)]);
  let key = keys.get(id);
  if (key === undefined) {
    key = createIdempotencyKey();
    keys.set(id, key);
  }
  try {
    const result = await send(key);
    keys.delete(id);
    return result;
  } catch (err) {
    if (
      err instanceof ApiError &&
      err.status >= 400 &&
      err.status < 500 &&
      err.status !== 408 &&
      err.code !== 'IDEMPOTENCY_CONFLICT'
    ) {
      keys.delete(id);
    }
    throw err;
  }
}
