import type { Context } from 'hono';
import type { AppEnv, IdempotencyContext } from '../env';
import { idempotencyKeys } from '../db/branch.schema';
import type { BranchDb } from '../db/client';
import { AppError } from './errors';
import { nowISO } from './time';

export function parsePositiveId(raw: string, field = 'id'): number {
  if (!/^[1-9]\d*$/.test(raw)) {
    throw new AppError('VALIDATION', { fields: { [field]: 'Invalid ID' } });
  }
  return Number(raw);
}

export async function readJsonBody(c: Context<AppEnv>): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new AppError('VALIDATION', { fields: { _root: 'Invalid JSON body' } });
  }
}

export function encodeIdCursor(lastId: number): string {
  return String(lastId);
}

export function decodeIdCursor(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  if (!/^[1-9]\d*$/.test(raw)) {
    throw new AppError('VALIDATION', { fields: { cursor: 'Invalid cursor' } });
  }
  return Number(raw);
}

export function buildIdempotencyInsertQuery(
  db: BranchDb,
  idem: IdempotencyContext,
  userId: number,
  responseBody: unknown | null,
  status = 200,
  refUid: string | null = null,
  at = nowISO(),
) {
  return db.insert(idempotencyKeys).values({
    key: idem.key,
    route: idem.route,
    user_id: userId,
    ref_uid: refUid,
    summary_json:
      responseBody === null
        ? null
        : JSON.stringify({
            body_hash: idem.bodyHash,
            status,
            body: responseBody,
          }),
    created_at: at,
  });
}
