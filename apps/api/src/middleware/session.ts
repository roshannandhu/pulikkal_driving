import type { ClientKind, Role } from '@pulikkal/shared/types';
import { eq } from 'drizzle-orm';
import type { MiddlewareHandler } from 'hono';
import { branches, sessions, users } from '../db/central.schema';
import { createCentralDb } from '../db/client';
import type { AppEnv } from '../env';
import { AppError } from '../lib/errors';
import {
  parseCookie,
  sessionLifetimeMs,
  sha256Hex,
  SLIDING_REFRESH_INTERVAL_MS,
} from '../lib/session';
import { now } from '../lib/time';

export const sessionMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  const authHeader = c.req.header('Authorization');
  let rawToken: string | null = null;
  if (authHeader) {
    const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (match) {
      rawToken = match[1].trim();
    }
  }

  if (!rawToken) {
    const cookieName = c.env.SESSION_COOKIE_NAME || 'sid';
    rawToken = parseCookie(c.req.header('Cookie'), cookieName);
  }

  if (!rawToken) {
    throw new AppError('UNAUTHENTICATED');
  }

  const tokenHash = await sha256Hex(rawToken);
  const centralDb = createCentralDb(c.env.DB_CENTRAL);

  const rows = await centralDb
    .select({
      sessionId: sessions.id,
      sessionClient: sessions.client,
      lastSeenAt: sessions.last_seen_at,
      expiresAt: sessions.expires_at,
      revokedAt: sessions.revoked_at,
      userId: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
      branchId: users.branch_id,
      staffId: users.staff_id,
      active: users.active,
      pictureUrl: users.picture_url,
      lastLoginAt: users.last_login_at,
      branchSlug: branches.slug,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.user_id, users.id))
    .leftJoin(branches, eq(users.branch_id, branches.id))
    .where(eq(sessions.token_hash, tokenHash))
    .limit(1);

  const row = rows[0];
  if (!row) {
    throw new AppError('UNAUTHENTICATED');
  }

  const currentNow = now();
  const currentIso = currentNow.toISOString();

  if (row.revokedAt !== null || row.active !== 1 || row.expiresAt <= currentIso) {
    throw new AppError('UNAUTHENTICATED');
  }

  const client = row.sessionClient as ClientKind;
  const lastSeenMs = Date.parse(row.lastSeenAt);
  if (!Number.isNaN(lastSeenMs) && currentNow.getTime() - lastSeenMs >= SLIDING_REFRESH_INTERVAL_MS) {
    const nextExpiresAt = new Date(currentNow.getTime() + sessionLifetimeMs(client)).toISOString();
    await centralDb
      .update(sessions)
      .set({
        last_seen_at: currentIso,
        expires_at: nextExpiresAt,
      })
      .where(eq(sessions.id, row.sessionId));
  }

  c.set('user', {
    id: row.userId,
    email: row.email,
    name: row.name,
    role: row.role as Role,
    branch_slug: row.branchSlug ?? null,
    staff_id: row.staffId ?? null,
    picture_url: row.pictureUrl ?? null,
    active: row.active === 1,
    last_login_at: row.lastLoginAt ?? null,
  });

  c.set('session', {
    id: row.sessionId,
    client,
    branchId: row.branchId ?? null,
  });

  const xClient = c.req.header('X-Client');
  c.set('client', xClient === 'web' || xClient === 'desktop' || xClient === 'android' ? xClient : client);

  await next();
};
