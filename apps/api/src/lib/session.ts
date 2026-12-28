import type { ClientKind } from '@pulikkal/shared/types';
import { and, eq, isNull, ne } from 'drizzle-orm';
import type { CentralDb } from '../db/client';
import { sessions } from '../db/central.schema';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
export const SLIDING_REFRESH_INTERVAL_MS = 60 * 60 * 1000;

export function sessionLifetimeMs(client: ClientKind): number {
  return client === 'android' ? THIRTY_DAYS_MS : SEVEN_DAYS_MS;
}

export function generateRandomToken(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

export async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function parseCookie(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === name) {
      try {
        return decodeURIComponent(part.slice(eqIdx + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function buildSessionCookie(name: string, token: string, maxAgeSeconds: number): string {
  return `${name}=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}`;
}

export function buildClearSessionCookie(name: string): string {
  return `${name}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;
}

export async function prepareSessionInsert(args: {
  db: CentralDb;
  userId: number;
  client: ClientKind;
  userAgent: string | null;
  nowDate: Date;
}) {
  const token = generateRandomToken(32);
  const tokenHash = await sha256Hex(token);
  const nowIso = args.nowDate.toISOString();
  const lifetimeMs = sessionLifetimeMs(args.client);
  const expiresAt = new Date(args.nowDate.getTime() + lifetimeMs).toISOString();

  const statement = args.db.insert(sessions).values({
    user_id: args.userId,
    token_hash: tokenHash,
    client: args.client,
    user_agent: args.userAgent,
    created_at: nowIso,
    last_seen_at: nowIso,
    expires_at: expiresAt,
    revoked_at: null,
  });

  return {
    token,
    expiresAt,
    maxAgeSeconds: Math.floor(lifetimeMs / 1000),
    statement,
  };
}

export async function createSession(args: {
  db: CentralDb;
  userId: number;
  client: ClientKind;
  userAgent: string | null;
  nowDate: Date;
}): Promise<{ token: string; expiresAt: string; maxAgeSeconds: number }> {
  const prepared = await prepareSessionInsert(args);
  await prepared.statement;
  return {
    token: prepared.token,
    expiresAt: prepared.expiresAt,
    maxAgeSeconds: prepared.maxAgeSeconds,
  };
}

export function revokeAllUserSessionsQuery(db: CentralDb, userId: number, nowIso: string) {
  return db
    .update(sessions)
    .set({ revoked_at: nowIso })
    .where(and(eq(sessions.user_id, userId), isNull(sessions.revoked_at)));
}

export function revokeOtherUserSessionsQuery(
  db: CentralDb,
  userId: number,
  keepSessionId: number,
  nowIso: string,
) {
  return db
    .update(sessions)
    .set({ revoked_at: nowIso })
    .where(
      and(
        eq(sessions.user_id, userId),
        ne(sessions.id, keepSessionId),
        isNull(sessions.revoked_at),
      ),
    );
}
