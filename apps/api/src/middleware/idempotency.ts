import type { EndpointId } from '@pulikkal/shared/permissions';
import type { MiddlewareHandler } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { AppEnv } from '../env';
import { AppError } from '../lib/errors';
import { sha256Hex } from '../lib/session';
import { nowISO } from '../lib/time';

interface StoredIdempotencySummary {
  body_hash: string;
  status: number;
  body: unknown;
}

function isIdempotencyUniqueError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /UNIQUE constraint failed.*idempotency_keys/i.test(msg);
}

export function idempotencyMiddleware(ep: EndpointId | string): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const user = c.var.user;
    const d1 = c.var.d1;
    if (!user || !d1) {
      throw new AppError('INTERNAL');
    }

    const key = c.req.header('Idempotency-Key')?.trim() ?? '';
    if (!key || key.length > 128) {
      throw new AppError('VALIDATION', {
        fields: { 'Idempotency-Key': 'Idempotency-Key header is required.' },
      });
    }

    const rawBody = await c.req.text();
    const bodyHash = await sha256Hex(rawBody);

    const checkExisting = async (): Promise<Response | null> => {
      const existing = await d1
        .prepare('SELECT route, user_id, summary_json FROM idempotency_keys WHERE key = ?1')
        .bind(key)
        .first<{ route: string; user_id: number; summary_json: string | null }>();

      if (!existing) {
        return null;
      }

      if (existing.route !== ep || existing.user_id !== user.id || !existing.summary_json) {
        throw new AppError('IDEMPOTENCY_CONFLICT');
      }

      let parsed: StoredIdempotencySummary;
      try {
        parsed = JSON.parse(existing.summary_json) as StoredIdempotencySummary;
      } catch {
        throw new AppError('IDEMPOTENCY_CONFLICT');
      }

      if (parsed.body_hash !== bodyHash) {
        throw new AppError('IDEMPOTENCY_CONFLICT');
      }

      return c.json(parsed.body, parsed.status as ContentfulStatusCode, {
        'Idempotent-Replay': 'true',
      });
    };

    const replay = await checkExisting();
    if (replay) {
      return replay;
    }

    c.set('idempotency', {
      key,
      route: ep,
      bodyHash,
      insertStatement(targetD1: D1Database, responseBody: unknown, status = 200, refUid: string | null = null) {
        const summary: StoredIdempotencySummary = {
          body_hash: bodyHash,
          status,
          body: responseBody,
        };
        return targetD1
          .prepare(
            'INSERT INTO idempotency_keys (key, route, user_id, ref_uid, summary_json, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)',
          )
          .bind(key, ep, user.id, refUid, JSON.stringify(summary), nowISO());
      },
    });

    try {
      await next();
    } catch (err) {
      if (isIdempotencyUniqueError(err)) {
        const concurrentReplay = await checkExisting();
        if (concurrentReplay) {
          return concurrentReplay;
        }
      }
      throw err;
    }
  };
}
