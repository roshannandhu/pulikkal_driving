import { env, SELF } from 'cloudflare:test';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../../src/index';
import { sha256Hex } from '../../src/lib/session';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { seedTestDatabases } from '../seed';

const TEST_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';
const GOOGLE_CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';

interface TestKeyMaterial {
  kid: string;
  privateKey: CryptoKey;
  publicJwk: JsonWebKey & { kid: string; alg: string; use: string };
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function jsonBase64Url(value: unknown): string {
  return toBase64Url(new TextEncoder().encode(JSON.stringify(value)));
}

async function generateSigningKey(kid = 'test-key-1'): Promise<TestKeyMaterial> {
  const pair = (await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair;

  const exported = (await crypto.subtle.exportKey('jwk', pair.publicKey)) as JsonWebKey;
  return {
    kid,
    privateKey: pair.privateKey,
    publicJwk: {
      ...exported,
      kid,
      alg: 'RS256',
      use: 'sig',
    },
  };
}

async function signGoogleJwt(
  key: TestKeyMaterial,
  payloadOverrides: Record<string, unknown>,
  headerOverrides: Record<string, unknown> = {},
): Promise<string> {
  const nowSec = Math.floor(Date.parse('2026-12-20T04:30:00Z') / 1000);
  const header = {
    alg: 'RS256',
    typ: 'JWT',
    kid: key.kid,
    ...headerOverrides,
  };
  const payload = {
    iss: 'https://accounts.google.com',
    aud: TEST_CLIENT_ID,
    sub: '1000000000001',
    email: 'staff.a@test',
    email_verified: true,
    name: 'Priya',
    picture: 'https://lh3.googleusercontent.com/a/test-avatar',
    iat: nowSec - 60,
    exp: nowSec + 3600,
    ...payloadOverrides,
  };

  const signingInput = `${jsonBase64Url(header)}.${jsonBase64Url(payload)}`;
  const sigBuffer = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key.privateKey,
    new TextEncoder().encode(signingInput),
  );
  return `${signingInput}.${toBase64Url(new Uint8Array(sigBuffer))}`;
}

describe('Google sign-in & desktop hand-off (P1-T05)', () => {
  let activeKey: TestKeyMaterial;

  beforeAll(async () => {
    await seedTestDatabases(env);
    activeKey = await generateSigningKey('google-test-kid-1');
  });

  beforeEach(() => {
    setTestClock(DEFAULT_TEST_CLOCK);
    const originalFetch = globalThis.fetch.bind(globalThis);
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);
      if (url === GOOGLE_CERTS_URL) {
        return new Response(JSON.stringify({ keys: [activeKey.publicJwk] }), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'public, max-age=3600',
          },
        });
      }
      return originalFetch(input, init);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetTestClock();
  });

  it('T-AUTH-01 signs in web user with valid Google token, sets HttpOnly/Secure/SameSite=Lax cookie, stores hash and updates last_login_at', async () => {
    const token = await signGoogleJwt(activeKey, { email: 'STAFF.A@TEST' });
    const res = await SELF.fetch('http://example.com/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.1' },
      body: JSON.stringify({
        credential: token,
        login_slug: 'pulikkal',
        client: 'web',
      }),
    });

    expect(res.status).toBe(200);
    const setCookie = res.headers.get('Set-Cookie') ?? '';
    expect(setCookie).toContain('sid=');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('Secure');
    expect(setCookie).toContain('SameSite=Lax');
    expect(setCookie).toContain('Path=/');

    const body = (await res.json()) as {
      user: { email: string; last_login_at: string | null; picture_url: string | null };
      home: string;
    };
    expect(body.user.email).toBe('staff.a@test');
    expect(body.user.last_login_at).toBe('2026-12-20T04:30:00.000Z');
    expect(body.home).toBe('/b/pulikkal');

    const cookieMatch = /sid=([^;]+)/.exec(setCookie);
    const rawSid = decodeURIComponent(cookieMatch![1]!);
    const expectedHash = await sha256Hex(rawSid);
    const dbSession = await env.DB_CENTRAL.prepare(
      'SELECT token_hash, client FROM sessions WHERE token_hash = ?',
    )
      .bind(expectedHash)
      .first<{ token_hash: string; client: string }>();
    expect(dbSession?.token_hash).toBe(expectedHash);
    expect(dbSession?.client).toBe('web');

    const dbUser = await env.DB_CENTRAL.prepare('SELECT last_login_at FROM users WHERE email = ?')
      .bind('staff.a@test')
      .first<{ last_login_at: string | null }>();
    expect(dbUser?.last_login_at).toBe('2026-12-20T04:30:00.000Z');
  });

  it('T-AUTH-02 rejects wrong aud, expired exp, unverified email, and bad signature with 401 GOOGLE_TOKEN_INVALID and creates no session', async () => {
    const beforeCount = (
      await env.DB_CENTRAL.prepare('SELECT COUNT(*) AS c FROM sessions').first<{ c: number }>()
    )?.c;

    const wrongAud = await signGoogleJwt(activeKey, { aud: 'other-client.apps.googleusercontent.com' });
    const expired = await signGoogleJwt(activeKey, {
      exp: Math.floor(Date.parse(DEFAULT_TEST_CLOCK) / 1000) - 5,
    });
    const unverified = await signGoogleJwt(activeKey, { email_verified: false });
    const valid = await signGoogleJwt(activeKey, {});
    const parts = valid.split('.');
    const badSig = `${parts[0]}.${parts[1]}.tamperedSignatureValue`;

    for (const credential of [wrongAud, expired, unverified, badSig, 'not-even-a-jwt']) {
      const res = await SELF.fetch('http://example.com/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.2' },
        body: JSON.stringify({
          credential,
          login_slug: 'pulikkal',
          client: 'web',
        }),
      });
      expect(res.status).toBe(401);
      const errBody = (await res.json()) as { error: { code: string } };
      expect(errBody.error.code).toBe('GOOGLE_TOKEN_INVALID');
    }

    const afterCount = (
      await env.DB_CENTRAL.prepare('SELECT COUNT(*) AS c FROM sessions').first<{ c: number }>()
    )?.c;
    expect(afterCount).toBe(beforeCount);
  });

  it('T-AUTH-03 refuses unlisted and inactive emails with 403 and logs auth.login_refused rows', async () => {
    const beforeAudit =
      (
        await env.DB_CENTRAL.prepare(
          "SELECT COUNT(*) AS c FROM admin_audit_log WHERE action = 'auth.login_refused'",
        ).first<{ c: number }>()
      )?.c ?? 0;

    const unlistedToken = await signGoogleJwt(activeKey, { email: 'stranger@gmail.com' });
    const resUnlisted = await SELF.fetch('http://example.com/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.3' },
      body: JSON.stringify({
        credential: unlistedToken,
        login_slug: 'pulikkal',
        client: 'web',
      }),
    });
    expect(resUnlisted.status).toBe(403);
    expect(((await resUnlisted.json()) as { error: { code: string } }).error.code).toBe('NOT_REGISTERED');

    const inactiveToken = await signGoogleJwt(activeKey, { email: 'inactive@test' });
    const resInactive = await SELF.fetch('http://example.com/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.3' },
      body: JSON.stringify({
        credential: inactiveToken,
        login_slug: 'pulikkal',
        client: 'web',
      }),
    });
    expect(resInactive.status).toBe(403);
    expect(((await resInactive.json()) as { error: { code: string } }).error.code).toBe('USER_INACTIVE');

    const afterAudit =
      (
        await env.DB_CENTRAL.prepare(
          "SELECT COUNT(*) AS c FROM admin_audit_log WHERE action = 'auth.login_refused'",
        ).first<{ c: number }>()
      )?.c ?? 0;
    expect(afterAudit).toBe(beforeAudit + 2);
  });

  it('T-AUTH-04 signs in on every login page and places the person by role (D-145), and keeps the Android app rule', async () => {
    const staffToken = await signGoogleJwt(activeKey, { email: 'staff.a@test' });
    const ownerToken = await signGoogleJwt(activeKey, { email: 'owner@test' });
    const countAudit = async (action: string) =>
      (
        await env.DB_CENTRAL.prepare('SELECT COUNT(*) AS c FROM admin_audit_log WHERE action = ?')
          .bind(action)
          .first<{ c: number }>()
      )?.c ?? 0;
    const refusedBefore = await countAudit('auth.login_refused');
    const loginsBefore = await countAudit('auth.login');

    // Staff on the other branch's page -> signed in, placed in their own branch (no page refuses a person)
    const r1 = await SELF.fetch('http://example.com/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.4' },
      body: JSON.stringify({ credential: staffToken, login_slug: 'branch2', client: 'web' }),
    });
    expect(r1.status).toBe(200);
    expect(r1.headers.get('Set-Cookie') ?? '').toContain('sid=');
    expect(((await r1.json()) as { home: string }).home).toBe('/b/pulikkal');

    // Staff on the owner's page -> signed in, placed in their own branch
    const r2 = await SELF.fetch('http://example.com/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.4' },
      body: JSON.stringify({ credential: staffToken, login_slug: 'admin', client: 'web' }),
    });
    expect(r2.status).toBe(200);
    expect(r2.headers.get('Set-Cookie') ?? '').toContain('sid=');
    const staffOnAdmin = (await r2.json()) as { home: string; user: { role: string; branch_slug: string } };
    expect(staffOnAdmin.home).toBe('/b/pulikkal');
    expect(staffOnAdmin.user).toMatchObject({ role: 'staff', branch_slug: 'pulikkal' });

    expect(await countAudit('auth.login_refused')).toBe(refusedBefore);
    expect(await countAudit('auth.login')).toBe(loginsBefore + 2);

    // Owner with pulikkal -> 200 with home /b/pulikkal
    const r3 = await SELF.fetch('http://example.com/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.4' },
      body: JSON.stringify({ credential: ownerToken, login_slug: 'pulikkal', client: 'web' }),
    });
    expect(r3.status).toBe(200);
    expect(((await r3.json()) as { home: string }).home).toBe('/b/pulikkal');

    // Owner with admin -> 200 with home /admin
    const r4 = await SELF.fetch('http://example.com/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.4' },
      body: JSON.stringify({ credential: ownerToken, login_slug: 'admin', client: 'web' }),
    });
    expect(r4.status).toBe(200);
    expect(((await r4.json()) as { home: string }).home).toBe('/admin');

    // Owner with a slug of no branch -> 200 with home /admin
    const r4b = await SELF.fetch('http://example.com/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.4' },
      body: JSON.stringify({ credential: ownerToken, login_slug: 'nobranch', client: 'web' }),
    });
    expect(r4b.status).toBe(200);
    expect(((await r4b.json()) as { home: string }).home).toBe('/admin');

    // Staff with login_slug app and client android -> 200 with token and home /b/pulikkal
    const r5 = await SELF.fetch('http://example.com/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.4' },
      body: JSON.stringify({ credential: staffToken, login_slug: 'app', client: 'android' }),
    });
    expect(r5.status).toBe(200);
    const androidBody = (await r5.json()) as { token: string; home: string };
    expect(androidBody.token.length).toBeGreaterThan(20);
    expect(androidBody.home).toBe('/b/pulikkal');
    expect(r5.headers.get('Set-Cookie')).toBeNull();

    // login_slug app with client web -> 400 VALIDATION
    const r6 = await SELF.fetch('http://example.com/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.4' },
      body: JSON.stringify({ credential: staffToken, login_slug: 'app', client: 'web' }),
    });
    expect(r6.status).toBe(400);
    expect(((await r6.json()) as { error: { code: string } }).error.code).toBe('VALIDATION');
  });

  it('T-AUTH-08 completes desktop hand-off once within 120s, rejects replay, expiry after 121s, and wrong state', async () => {
    const staffToken = await signGoogleJwt(activeKey, { email: 'staff.a@test' });
    const state1 = 'a'.repeat(43);

    const signRes = await SELF.fetch('http://example.com/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.5' },
      body: JSON.stringify({
        credential: staffToken,
        login_slug: 'pulikkal',
        client: 'desktop',
        state: state1,
      }),
    });
    expect(signRes.status).toBe(200);
    // Desktop EP-AUTH-01 itself sets no session cookie
    expect(signRes.headers.get('Set-Cookie')).toBeNull();
    const { handoff_code: code1 } = (await signRes.json()) as { handoff_code: string };
    expect(code1.length).toBeGreaterThan(20);

    // 1. First finish succeeds -> 302 to home with cookie & desktop session
    const finish1 = await SELF.fetch(
      `http://example.com/api/auth/desktop/finish?code=${encodeURIComponent(code1)}&state=${encodeURIComponent(state1)}`,
      { redirect: 'manual', headers: { 'CF-Connecting-IP': '198.51.100.5' } },
    );
    expect(finish1.status).toBe(302);
    expect(finish1.headers.get('Location')).toBe('/b/pulikkal');
    const cookieHeader = finish1.headers.get('Set-Cookie') ?? '';
    expect(cookieHeader).toContain('sid=');
    const sidMatch = /sid=([^;]+)/.exec(cookieHeader);
    const sidHash = await sha256Hex(decodeURIComponent(sidMatch![1]!));
    const sessRow = await env.DB_CENTRAL.prepare('SELECT client FROM sessions WHERE token_hash = ?')
      .bind(sidHash)
      .first<{ client: string }>();
    expect(sessRow?.client).toBe('desktop');

    // 2. Replay -> 302 to /admin/login?error=HANDOFF_INVALID
    const replay = await SELF.fetch(
      `http://example.com/api/auth/desktop/finish?code=${encodeURIComponent(code1)}&state=${encodeURIComponent(state1)}`,
      { redirect: 'manual', headers: { 'CF-Connecting-IP': '198.51.100.5' } },
    );
    expect(replay.status).toBe(302);
    expect(replay.headers.get('Location')).toBe('/admin/login?error=HANDOFF_INVALID');
    expect(replay.headers.get('Set-Cookie')).toBeNull();

    // 3. New code finished after 121 seconds -> 302 HANDOFF_INVALID
    const state2 = 'b'.repeat(43);
    const signRes2 = await SELF.fetch('http://example.com/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.5' },
      body: JSON.stringify({
        credential: staffToken,
        login_slug: 'pulikkal',
        client: 'desktop',
        state: state2,
      }),
    });
    const { handoff_code: code2 } = (await signRes2.json()) as { handoff_code: string };
    setTestClock('2026-12-20T04:32:01Z'); // 121 seconds later
    const expiredRes = await SELF.fetch(
      `http://example.com/api/auth/desktop/finish?code=${encodeURIComponent(code2)}&state=${encodeURIComponent(state2)}`,
      { redirect: 'manual', headers: { 'CF-Connecting-IP': '198.51.100.5' } },
    );
    expect(expiredRes.status).toBe(302);
    expect(expiredRes.headers.get('Location')).toBe('/admin/login?error=HANDOFF_INVALID');

    // 4. New code finished with wrong state -> 302 HANDOFF_INVALID
    setTestClock(DEFAULT_TEST_CLOCK);
    const state3 = 'c'.repeat(43);
    const signRes3 = await SELF.fetch('http://example.com/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.5' },
      body: JSON.stringify({
        credential: staffToken,
        login_slug: 'pulikkal',
        client: 'desktop',
        state: state3,
      }),
    });
    const { handoff_code: code3 } = (await signRes3.json()) as { handoff_code: string };
    const wrongStateRes = await SELF.fetch(
      `http://example.com/api/auth/desktop/finish?code=${encodeURIComponent(code3)}&state=${encodeURIComponent('d'.repeat(43))}`,
      { redirect: 'manual', headers: { 'CF-Connecting-IP': '198.51.100.5' } },
    );
    expect(wrongStateRes.status).toBe(302);
    expect(wrongStateRes.headers.get('Location')).toBe('/admin/login?error=HANDOFF_INVALID');
  });

  it('returns 429 RATE_LIMITED when AUTH_RATE_LIMIT binding rejects', async () => {
    const staffToken = await signGoogleJwt(activeKey, { email: 'staff.a@test' });
    const fakeRateLimit: RateLimit = {
      limit: async () => ({ success: false }),
    };

    const res = await app.request(
      'http://example.com/api/auth/google',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential: staffToken, login_slug: 'pulikkal', client: 'web' }),
      },
      { ...env, AUTH_RATE_LIMIT: fakeRateLimit },
    );
    expect(res.status).toBe(429);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('RATE_LIMITED');
  });
});
