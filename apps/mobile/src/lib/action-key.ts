import { ApiError } from '@pulikkal/shared';
import * as Crypto from 'expo-crypto';

export type ActionKeyMap = Map<string, string>;

export function createActionKey(): string {
  return Crypto.randomUUID();
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Sends a mutation using an Idempotency-Key per docs/05 §1 and docs/10 §9:
 * - Creates one UUID when first pressed and reuses it only after no answer (network failure).
 * - Rotates/clears after any server answer (success or HTTP error).
 * - Waits 1 second and retries with the same key up to 3 times on 409 IDEMPOTENCY_CONFLICT.
 */
export async function sendWithActionKey<T>(
  map: ActionKeyMap,
  slot: string,
  fn: (key: string) => Promise<T>,
): Promise<T> {
  let key = map.get(slot);
  if (!key) {
    key = createActionKey();
    map.set(slot, key);
  }

  for (let attempt = 0; attempt <= 3; attempt += 1) {
    try {
      const result = await fn(key);
      map.delete(slot);
      return result;
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'IDEMPOTENCY_CONFLICT' && attempt < 3) {
          await wait(1000);
          continue;
        }
        map.delete(slot);
        throw err;
      }
      // Network error (no answer): keep the same key for the next explicit press.
      throw err;
    }
  }

  map.delete(slot);
  throw new Error('Could not complete request.');
}
