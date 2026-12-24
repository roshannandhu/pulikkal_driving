import { AppError } from './errors';

const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const VALID_ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);
const DEFAULT_JWKS_TTL_MS = 3600 * 1000;
const MIN_REFRESH_GAP_MS = 60 * 1000;

export interface GoogleJwk extends JsonWebKey {
  kid?: string;
  alg?: string;
  use?: string;
}

export interface VerifiedGoogleClaims {
  email: string;
  picture: string | null;
  sub: string | null;
}

interface CachedJwks {
  keys: GoogleJwk[];
  fetchedAtMs: number;
  expiresAtMs: number;
}

let cachedJwks: CachedJwks | null = null;

export function resetGoogleJwksCacheForTests(): void {
  cachedJwks = null;
}

function decodeBase64UrlToBytes(segment: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(segment)) {
    throw new AppError('GOOGLE_TOKEN_INVALID');
  }
  const padded = segment.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat((4 - (segment.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    throw new AppError('GOOGLE_TOKEN_INVALID');
  }
}

function decodeJsonSegment(segment: string): Record<string, unknown> {
  try {
    const bytes = decodeBase64UrlToBytes(segment);
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new AppError('GOOGLE_TOKEN_INVALID');
    }
    return parsed as Record<string, unknown>;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError('GOOGLE_TOKEN_INVALID');
  }
}

function parseMaxAgeMs(cacheControl: string | null): number {
  if (!cacheControl) return DEFAULT_JWKS_TTL_MS;
  const match = /max-age=(\d+)/i.exec(cacheControl);
  if (!match) return DEFAULT_JWKS_TTL_MS;
  const seconds = Number(match[1]);
  if (!Number.isFinite(seconds) || seconds <= 0) return DEFAULT_JWKS_TTL_MS;
  return Math.min(seconds * 1000, DEFAULT_JWKS_TTL_MS);
}

async function fetchGoogleJwks(nowMs: number, forceRefresh = false): Promise<GoogleJwk[]> {
  if (!forceRefresh && cachedJwks && nowMs < cachedJwks.expiresAtMs) {
    return cachedJwks.keys;
  }
  if (forceRefresh && cachedJwks && nowMs - cachedJwks.fetchedAtMs < MIN_REFRESH_GAP_MS) {
    return cachedJwks.keys;
  }

  let res: Response;
  try {
    res = await fetch(GOOGLE_JWKS_URL, {
      headers: { Accept: 'application/json' },
    });
  } catch {
    throw new AppError('GOOGLE_TOKEN_INVALID');
  }
  if (!res.ok) {
    throw new AppError('GOOGLE_TOKEN_INVALID');
  }

  const body = (await res.json().catch(() => null)) as { keys?: unknown } | null;
  if (!body || !Array.isArray(body.keys)) {
    throw new AppError('GOOGLE_TOKEN_INVALID');
  }

  const keys = body.keys as GoogleJwk[];
  const ttlMs = parseMaxAgeMs(res.headers.get('Cache-Control'));
  cachedJwks = {
    keys,
    fetchedAtMs: nowMs,
    expiresAtMs: nowMs + ttlMs,
  };
  return keys;
}

async function findJwkByKid(kid: string, nowMs: number): Promise<GoogleJwk | null> {
  const keys = await fetchGoogleJwks(nowMs, false);
  const hit = keys.find((k) => k.kid === kid && k.kty === 'RSA');
  if (hit) return hit;

  const refreshed = await fetchGoogleJwks(nowMs, true);
  return refreshed.find((k) => k.kid === kid && k.kty === 'RSA') ?? null;
}

/**
 * Verifies a Google Identity Services ID token (RS256 signature against Google JWKS,
 * iss, aud, exp, nbf, email_verified). Uses Web Crypto with a 1-hour JWKS cache.
 */
export async function verifyGoogleIdToken(
  credential: string,
  expectedClientId: string,
  nowDate: Date,
): Promise<VerifiedGoogleClaims> {
  if (!expectedClientId) {
    throw new AppError('GOOGLE_TOKEN_INVALID');
  }

  const parts = credential.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new AppError('GOOGLE_TOKEN_INVALID');
  }

  const [headerSeg, payloadSeg, sigSeg] = parts;
  const header = decodeJsonSegment(headerSeg);
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new AppError('GOOGLE_TOKEN_INVALID');
  }

  const nowMs = nowDate.getTime();
  const jwk = await findJwkByKid(header.kid, nowMs);
  if (!jwk) {
    throw new AppError('GOOGLE_TOKEN_INVALID');
  }

  let verifiedSig = false;
  try {
    const key = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const sigBytes = decodeBase64UrlToBytes(sigSeg);
    const signingInput = new TextEncoder().encode(`${headerSeg}.${payloadSeg}`);
    verifiedSig = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sigBytes, signingInput);
  } catch {
    verifiedSig = false;
  }

  if (!verifiedSig) {
    throw new AppError('GOOGLE_TOKEN_INVALID');
  }

  const payload = decodeJsonSegment(payloadSeg);
  const nowSec = Math.floor(nowMs / 1000);

  if (typeof payload.iss !== 'string' || !VALID_ISSUERS.has(payload.iss)) {
    throw new AppError('GOOGLE_TOKEN_INVALID');
  }
  if (payload.aud !== expectedClientId) {
    throw new AppError('GOOGLE_TOKEN_INVALID');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new AppError('GOOGLE_TOKEN_INVALID');
  }
  if (payload.nbf !== undefined && (typeof payload.nbf !== 'number' || payload.nbf > nowSec + 60)) {
    throw new AppError('GOOGLE_TOKEN_INVALID');
  }
  if (payload.email_verified !== true) {
    throw new AppError('GOOGLE_TOKEN_INVALID');
  }
  if (typeof payload.email !== 'string' || !payload.email.trim()) {
    throw new AppError('GOOGLE_TOKEN_INVALID');
  }

  const picture =
    typeof payload.picture === 'string' && payload.picture.trim().length > 0
      ? payload.picture.trim()
      : null;
  const sub = typeof payload.sub === 'string' ? payload.sub : null;

  return {
    email: payload.email.trim().toLowerCase(),
    picture,
    sub,
  };
}
