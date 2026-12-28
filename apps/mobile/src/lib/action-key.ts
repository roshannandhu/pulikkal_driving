import { ApiError } from '@pulikkal/shared';
import * as Crypto from 'expo-crypto';
import { getCurrentBranchSlug } from '../session';

// One entry per unanswered request body (D-082, D-084): the slot and body text map to the
// Idempotency-Key that body got first. ponytail: not pruned; entries end with the screen.
export type ActionKeyMap = Map<string, string>;

/** What every attempt of one action sends: pass it to the client call as its request options. */
export interface ActionRequestOptions {
  idempotencyKey: string;
  branch: string | null;
}

export function createActionKey(): string {
  return Crypto.randomUUID();
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// The body as JSON with the keys of every object sorted, so the same fields in another order match.
function stableBody(body: unknown): string {
  return JSON.stringify(body, (_name, value: unknown) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    return Object.fromEntries(keys.map((k) => [k, record[k]]));
  });
}

/**
 * Sends a mutation with an Idempotency-Key (docs/05 §1, docs/10 §9, D-082, D-084).
 * - A key belongs to one unanswered request body. A changed body gets a new key. A body that
 *   changes back to an earlier one before any answer reuses the key it got first.
 * - The key is kept across closing and reopening a sheet, because the map lives in the screen.
 * - It is dropped only on a success, or on a 4xx answer other than 408 Request Timeout and 409
 *   IDEMPOTENCY_CONFLICT (ApiError status 400 to 499), and only for its own body. A 5xx, a network
 *   error, a 408 and a 409 IDEMPOTENCY_CONFLICT keep it, also when the automatic repeats end with
 *   that conflict.
 * - Waits 1 second and retries with the same key up to 3 times on 409 IDEMPOTENCY_CONFLICT.
 * - The branch is read once, when the action starts. Every attempt carries that branch, so a Super
 *   Admin who switches branch during the repeats never sends this action to the other branch.
 */
export async function sendWithActionKey<T>(
  map: ActionKeyMap,
  slot: string,
  body: unknown,
  fn: (options: ActionRequestOptions) => Promise<T>,
): Promise<T> {
  const id = JSON.stringify([slot, stableBody(body)]);
  const key = map.get(id) ?? createActionKey();
  map.set(id, key);
  const options: ActionRequestOptions = { idempotencyKey: key, branch: getCurrentBranchSlug() };

  for (let attempt = 0; attempt <= 3; attempt += 1) {
    try {
      const result = await fn(options);
      map.delete(id);
      return result;
    } catch (err) {
      if (err instanceof ApiError) {
        const conflict = err.status === 409 && err.code === 'IDEMPOTENCY_CONFLICT';
        if (conflict && attempt < 3) {
          await wait(1000);
          continue;
        }
        // Final 4xx answers drop the key, except 408 (a time-out, D-084). The conflict (also after the
        // repeats) and 5xx keep it.
        if (err.status >= 400 && err.status < 500 && err.status !== 408 && !conflict) map.delete(id);
        throw err;
      }
      // Network error: no answer, so the entry stays for the next press.
      throw err;
    }
  }

  throw new Error('Could not complete request.');
}
