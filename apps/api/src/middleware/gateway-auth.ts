import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../env';
import { AppError } from '../lib/errors';

const encoder = new TextEncoder();

async function constantTimeEqual(a: string, b: string): Promise<boolean> {
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(a)),
    crypto.subtle.digest('SHA-256', encoder.encode(b)),
  ]);
  const bytesA = new Uint8Array(hashA);
  const bytesB = new Uint8Array(hashB);
  let diff = a.length ^ b.length;
  for (let i = 0; i < bytesA.length; i += 1) {
    diff |= bytesA[i]! ^ bytesB[i]!;
  }
  return diff === 0;
}

/**
 * Shared-secret bearer authentication for /api/gateway/* (docs/05 §6, docs/12 §5 S9).
 * User sessions (cookies or user bearer tokens) are never accepted.
 */
export const gatewayAuthMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  const expected = c.env.GATEWAY_SECRET?.trim() ?? '';
  if (!expected) {
    throw new AppError('UNAUTHENTICATED');
  }

  const authHeader = c.req.header('Authorization') ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  const provided = match?.[1]?.trim() ?? '';
  if (!provided) {
    throw new AppError('UNAUTHENTICATED');
  }

  const valid = await constantTimeEqual(provided, expected);
  if (!valid) {
    throw new AppError('UNAUTHENTICATED');
  }

  await next();
};
