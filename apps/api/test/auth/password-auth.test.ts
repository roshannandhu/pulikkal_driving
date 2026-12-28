import { env, SELF } from 'cloudflare:test';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../../src/index';
import type { Env } from '../../src/env';
import { sha256Hex } from '../../src/lib/session';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { authHeaders, SAMPLE_PASSWORD, seedTestDatabases, signInAs } from '../seed';

const TEST_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';
const GOOGLE_CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const RESEND_URL = 'https://api.resend.com/emails';

interface SentEmail {
  from: string;
  to: string[];
  subject: string;
  text: string;
}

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

async function generateSigningKey(kid = 'pw-test-key-1'): Promise<TestKeyMaterial> {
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
    publicJwk: { ...exported, kid, alg: 'RS256', use: 'sig' },
  };
}

async function signGoogleJwt(
  key: TestKeyMaterial,
  payloadOverrides: Record<string, unknown>,
  nowIso = DEFAULT_TEST_CLOCK,
): Promise<string> {
  const nowSec = Math.floor(Date.parse(nowIso) / 1000);
  const header = { alg: 'RS256', typ: 'JWT', kid: key.kid };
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

function extractTokenFromEmail(text: string): string {
  const match = /\/reset-password\?token=([A-Za-z0-9_-]+)/.exec(text);
  if (!match) {
    throw new Error(`No reset token found in email text: ${text}`);
  }
  return match[1]!;
}

async function callAppWithMailEnv(
  path: string,
  init: RequestInit,
  overrides: Partial<Env> = {},
): Promise<Response> {
  const testEnv: Env = {
    ...(env as unknown as Env),
    RESEND_API_KEY: 'stub-resend-test-key',
    MAIL_FROM: 'Pulikkal Motor Driving School <onboarding@resend.dev>',
    AUTH_RATE_LIMIT: undefined,
    ...overrides,
  };
  return app.fetch(new Request(`http://example.com${path}`, init), testEnv);
}

describe('Password sign-in, user ID, and password reset (Stage B12, D-115)', () => {
  let activeKey: TestKeyMaterial;
  let sentEmails: SentEmail[];
  let resendBehavior: 'ok' | '500' | 'throw';

  beforeAll(async () => {
    await seedTestDatabases(env);
    activeKey = await generateSigningKey('pw-google-kid-1');
  });

  beforeEach(() => {
    setTestClock(DEFAULT_TEST_CLOCK);
    sentEmails = [];
    resendBehavior = 'ok';
    const originalFetch = globalThis.fetch.bind(globalThis);
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);
      if (url === GOOGLE_CERTS_URL) {
        return new Response(JSON.stringify({ keys: [activeKey.publicJwk] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' },
        });
      }
      if (url === RESEND_URL) {
        if (resendBehavior === 'throw') {
          throw new Error('simulated resend network error');
        }
        if (resendBehavior === '500') {
          return new Response(JSON.stringify({ message: 'server error' }), { status: 500 });
        }
        const parsed = JSON.parse(String(init?.body ?? '{}')) as SentEmail;
        sentEmails.push(parsed);
        return new Response(JSON.stringify({ id: `email_${sentEmails.length}` }), { status: 200 });
      }
      return originalFetch(input, init);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetTestClock();
  });

  it('T-AUTH-12 returns username and has_password on /api/me alongside branches', async () => {
    const owner = await signInAs('owner@test', 'web');
    const staff = await signInAs('staff.a@test', 'web');

    const ownerMe = await SELF.fetch('http://example.com/api/me', { headers: authHeaders(owner) });
    expect(ownerMe.status).toBe(200);
    const ownerBody = (await ownerMe.json()) as {
      branches: { slug: string }[];
      username: string | null;
      has_password: boolean;
    };
    expect(ownerBody.branches.map((b) => b.slug)).toEqual(['pulikkal', 'branch2']);
    expect(ownerBody.username).toBe('owner');
    expect(ownerBody.has_password).toBe(true);

    const staffMe = await SELF.fetch('http://example.com/api/me', { headers: authHeaders(staff) });
    expect(staffMe.status).toBe(200);
    const staffBody = (await staffMe.json()) as {
      branches: { slug: string }[];
      username: string | null;
      has_password: boolean;
    };
    expect(staffBody.branches.map((b) => b.slug)).toEqual(['pulikkal']);
    expect(staffBody.username).toBe('staff.a');
    expect(staffBody.has_password).toBe(true);
  });

  it('T-AUTH-15 signs in with Gmail, user ID, and mixed-case spaced user ID across web, android, and desktop', async () => {
    const auditBefore =
      (
        await env.DB_CENTRAL.prepare(
          "SELECT COUNT(*) AS c FROM admin_audit_log WHERE action = 'auth.password_login'",
        ).first<{ c: number }>()
      )?.c ?? 0;

    // 1. Web by Gmail
    const rEmail = await SELF.fetch('http://example.com/api/auth/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.15' },
      body: JSON.stringify({
        login: 'staff.a@test',
        password: SAMPLE_PASSWORD,
        login_slug: 'pulikkal',
        client: 'web',
      }),
    });
    expect(rEmail.status).toBe(200);
    expect(rEmail.headers.get('Set-Cookie')).toContain('sid=');
    const bEmail = (await rEmail.json()) as { user: { email: string; last_login_at: string }; home: string };
    expect(bEmail.user.email).toBe('staff.a@test');
    expect(bEmail.user.last_login_at).toBe('2026-12-20T04:30:00.000Z');
    expect(bEmail.home).toBe('/b/pulikkal');

    // 2. Web by user ID
    const rUser = await SELF.fetch('http://example.com/api/auth/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.15' },
      body: JSON.stringify({
        login: 'staff.a',
        password: SAMPLE_PASSWORD,
        login_slug: 'pulikkal',
        client: 'web',
      }),
    });
    expect(rUser.status).toBe(200);
    expect(rUser.headers.get('Set-Cookie')).toContain('sid=');

    // 3. Web by uppercase + whitespace user ID
    const rMixed = await SELF.fetch('http://example.com/api/auth/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.15' },
      body: JSON.stringify({
        login: '  STAFF.A  ',
        password: SAMPLE_PASSWORD,
        login_slug: 'pulikkal',
        client: 'web',
      }),
    });
    expect(rMixed.status).toBe(200);
    expect(rMixed.headers.get('Set-Cookie')).toContain('sid=');

    // 4. Android with login_slug "app"
    const rAndroid = await SELF.fetch('http://example.com/api/auth/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.15' },
      body: JSON.stringify({
        login: 'staff.a',
        password: SAMPLE_PASSWORD,
        login_slug: 'app',
        client: 'android',
      }),
    });
    expect(rAndroid.status).toBe(200);
    const bAndroid = (await rAndroid.json()) as { token: string; home: string };
    expect(bAndroid.token.length).toBeGreaterThan(20);
    expect(bAndroid.home).toBe('/b/pulikkal');

    // 5. Desktop with 43-char state -> handoff_code and NO cookie
    const desktopState = 's'.repeat(43);
    const rDesktop = await SELF.fetch('http://example.com/api/auth/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.15' },
      body: JSON.stringify({
        login: 'staff.a',
        password: SAMPLE_PASSWORD,
        login_slug: 'pulikkal',
        client: 'desktop',
        state: desktopState,
      }),
    });
    expect(rDesktop.status).toBe(200);
    expect(rDesktop.headers.get('Set-Cookie')).toBeNull();
    const bDesktop = (await rDesktop.json()) as { handoff_code: string };
    expect(bDesktop.handoff_code.length).toBeGreaterThan(20);

    // Verify failed_logins is 0 and 5 auth.password_login audit rows exist
    const dbUser = await env.DB_CENTRAL.prepare(
      'SELECT failed_logins, last_login_at FROM users WHERE email = ?',
    )
      .bind('staff.a@test')
      .first<{ failed_logins: number; last_login_at: string }>();
    expect(dbUser?.failed_logins).toBe(0);
    expect(dbUser?.last_login_at).toBe('2026-12-20T04:30:00.000Z');

    const auditAfter =
      (
        await env.DB_CENTRAL.prepare(
          "SELECT COUNT(*) AS c FROM admin_audit_log WHERE action = 'auth.password_login'",
        ).first<{ c: number }>()
      )?.c ?? 0;
    expect(auditAfter).toBe(auditBefore + 5);
  });

  it('T-AUTH-16 returns identical 401 BAD_CREDENTIALS for unknown email, unknown user ID, user with no password, and wrong password', async () => {
    const owner = await signInAs('owner@test', 'web');
    const createRes = await SELF.fetch('http://example.com/api/admin/users', {
      method: 'POST',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        email: 'nopassword@test',
        name: 'No Password User',
        role: 'staff',
        branch_id: 1,
      }),
    });
    expect(createRes.status).toBe(200);

    const sessionsBefore = (
      await env.DB_CENTRAL.prepare('SELECT COUNT(*) AS c FROM sessions').first<{ c: number }>()
    )!.c;
    const auditBefore = (
      await env.DB_CENTRAL.prepare(
        "SELECT COUNT(*) AS c FROM admin_audit_log WHERE action = 'auth.login_refused'",
      ).first<{ c: number }>()
    )!.c;

    const attempts = [
      { login: 'unknown@test', password: 'wrongpassword' },
      { login: 'unknown_id', password: 'wrongpassword' },
      { login: 'nopassword@test', password: 'anypassword123' },
      { login: 'staff.a', password: 'wrongpassword' },
    ];

    const bodies: string[] = [];
    for (const attempt of attempts) {
      const res = await SELF.fetch('http://example.com/api/auth/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.16' },
        body: JSON.stringify({
          ...attempt,
          login_slug: 'pulikkal',
          client: 'web',
        }),
      });
      expect(res.status).toBe(401);
      const text = await res.text();
      expect(JSON.parse(text).error.code).toBe('BAD_CREDENTIALS');
      bodies.push(text);
    }

    // All four bodies must be byte-for-byte identical.
    expect(new Set(bodies).size).toBe(1);

    const sessionsAfter = (
      await env.DB_CENTRAL.prepare('SELECT COUNT(*) AS c FROM sessions').first<{ c: number }>()
    )!.c;
    expect(sessionsAfter).toBe(sessionsBefore);

    const auditAfter = (
      await env.DB_CENTRAL.prepare(
        "SELECT COUNT(*) AS c FROM admin_audit_log WHERE action = 'auth.login_refused'",
      ).first<{ c: number }>()
    )!.c;
    expect(auditAfter).toBe(auditBefore + 4);

    // Clean up staff.a failed_logins for subsequent tests
    await env.DB_CENTRAL.prepare("UPDATE users SET failed_logins = 0, locked_until = NULL WHERE email = 'staff.a@test'").run();
  });

  it('T-AUTH-17 enforces login_slug and inactive rules only after password verification', async () => {
    const post = (body: Record<string, unknown>) =>
      SELF.fetch('http://example.com/api/auth/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.17' },
        body: JSON.stringify(body),
      });

    // staff.a on branch2 -> WRONG_BRANCH
    const r1 = await post({ login: 'staff.a', password: SAMPLE_PASSWORD, login_slug: 'branch2', client: 'web' });
    expect(r1.status).toBe(403);
    expect(((await r1.json()) as { error: { code: string } }).error.code).toBe('WRONG_BRANCH');

    // staff.a on admin -> WRONG_LOGIN_PAGE
    const r2 = await post({ login: 'staff.a', password: SAMPLE_PASSWORD, login_slug: 'admin', client: 'web' });
    expect(r2.status).toBe(403);
    expect(((await r2.json()) as { error: { code: string } }).error.code).toBe('WRONG_LOGIN_PAGE');

    // inactive with right password -> USER_INACTIVE
    const r3 = await post({ login: 'inactive', password: SAMPLE_PASSWORD, login_slug: 'pulikkal', client: 'web' });
    expect(r3.status).toBe(403);
    expect(((await r3.json()) as { error: { code: string } }).error.code).toBe('USER_INACTIVE');

    // owner on pulikkal -> 200 /b/pulikkal
    const r4 = await post({ login: 'owner', password: SAMPLE_PASSWORD, login_slug: 'pulikkal', client: 'web' });
    expect(r4.status).toBe(200);
    expect(((await r4.json()) as { home: string }).home).toBe('/b/pulikkal');

    // owner on admin -> 200 /admin
    const r5 = await post({ login: 'owner', password: SAMPLE_PASSWORD, login_slug: 'admin', client: 'web' });
    expect(r5.status).toBe(200);
    expect(((await r5.json()) as { home: string }).home).toBe('/admin');

    // staff.a with login_slug app + client web -> 400 VALIDATION
    const r6 = await post({ login: 'staff.a', password: SAMPLE_PASSWORD, login_slug: 'app', client: 'web' });
    expect(r6.status).toBe(400);
    expect(((await r6.json()) as { error: { code: string } }).error.code).toBe('VALIDATION');

    // inactive with WRONG password -> 401 BAD_CREDENTIALS (never reveals inactive)
    const r7 = await post({ login: 'inactive', password: 'wrongpassword', login_slug: 'pulikkal', client: 'web' });
    expect(r7.status).toBe(401);
    expect(((await r7.json()) as { error: { code: string } }).error.code).toBe('BAD_CREDENTIALS');
  });

  it('T-AUTH-18 locks password sign-in for 15 minutes after 5 consecutive wrong passwords while Google sign-in still works', async () => {
    await env.DB_CENTRAL.prepare(
      "UPDATE users SET failed_logins = 0, locked_until = NULL WHERE email = 'staff.a@test'",
    ).run();

    const attempt = (password: string, ip: string) =>
      SELF.fetch('http://example.com/api/auth/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
        body: JSON.stringify({
          login: 'staff.a',
          password,
          login_slug: 'pulikkal',
          client: 'web',
        }),
      });

    // 4 wrong -> 1 right -> 4 wrong (should NOT lock)
    for (let i = 0; i < 4; i += 1) {
      expect((await attempt('wrong-pass', '198.51.100.181')).status).toBe(401);
    }
    expect((await attempt(SAMPLE_PASSWORD, '198.51.100.181')).status).toBe(200);
    for (let i = 0; i < 4; i += 1) {
      expect((await attempt('wrong-pass', '198.51.100.182')).status).toBe(401);
    }

    // 5th consecutive wrong -> 401 BAD_CREDENTIALS + sets locked_until and audits { locked: true }
    const fifth = await attempt('wrong-pass', '198.51.100.182');
    expect(fifth.status).toBe(401);
    expect(((await fifth.json()) as { error: { code: string } }).error.code).toBe('BAD_CREDENTIALS');

    const lockedAudit = await env.DB_CENTRAL.prepare(
      "SELECT after_json FROM admin_audit_log WHERE action = 'auth.login_refused' AND entity_id = 2 ORDER BY id DESC LIMIT 1",
    ).first<{ after_json: string }>();
    expect(JSON.parse(lockedAudit!.after_json)).toMatchObject({ locked: true });

    // Right password at once -> 429 ACCOUNT_LOCKED
    const lockedRes = await attempt(SAMPLE_PASSWORD, '198.51.100.183');
    expect(lockedRes.status).toBe(429);
    expect(((await lockedRes.json()) as { error: { code: string } }).error.code).toBe('ACCOUNT_LOCKED');

    // Google sign-in still works immediately while locked
    const googleToken = await signGoogleJwt(activeKey, { email: 'staff.a@test' });
    const googleRes = await SELF.fetch('http://example.com/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.183' },
      body: JSON.stringify({ credential: googleToken, login_slug: 'pulikkal', client: 'web' }),
    });
    expect(googleRes.status).toBe(200);

    // 15 minutes and 1 second later -> right password works and resets failed_logins
    setTestClock(new Date(Date.parse(DEFAULT_TEST_CLOCK) + 15 * 60 * 1000 + 1000).toISOString());
    const afterLock = await attempt(SAMPLE_PASSWORD, '198.51.100.184');
    expect(afterLock.status).toBe(200);

    const userRow = await env.DB_CENTRAL.prepare(
      "SELECT failed_logins, locked_until FROM users WHERE email = 'staff.a@test'",
    ).first<{ failed_logins: number; locked_until: string | null }>();
    expect(userRow?.failed_logins).toBe(0);
    expect(userRow?.locked_until).toBeNull();

    // Concurrent lockout race regression: at failed_logins = 4, two simultaneous wrong passwords
    // must keep locked_until set, emit exactly one { locked: true } audit row, and lock out the next login.
    await env.DB_CENTRAL.prepare(
      "UPDATE users SET failed_logins = 4, locked_until = NULL WHERE email = 'staff.a@test'",
    ).run();
    const lockAuditsBefore = (
      await env.DB_CENTRAL.prepare(
        "SELECT COUNT(*) AS c FROM admin_audit_log WHERE action = 'auth.login_refused' AND entity_id = 2 AND after_json LIKE '%\"locked\":true%'",
      ).first<{ c: number }>()
    )!.c;

    const [raceFail1, raceFail2] = await Promise.all([
      callAppWithMailEnv('/api/auth/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login: 'staff.a', password: 'wrong-pass', login_slug: 'pulikkal', client: 'web' }),
      }),
      callAppWithMailEnv('/api/auth/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login: 'staff.a', password: 'wrong-pass', login_slug: 'pulikkal', client: 'web' }),
      }),
    ]);
    expect([raceFail1.status, raceFail2.status].sort()).toEqual([401, 429]);

    const afterRaceLock = await env.DB_CENTRAL.prepare(
      "SELECT failed_logins, locked_until FROM users WHERE email = 'staff.a@test'",
    ).first<{ failed_logins: number; locked_until: string | null }>();
    expect(afterRaceLock?.failed_logins).toBe(0);
    expect(afterRaceLock?.locked_until).not.toBeNull();

    const lockAuditsAfter = (
      await env.DB_CENTRAL.prepare(
        "SELECT COUNT(*) AS c FROM admin_audit_log WHERE action = 'auth.login_refused' AND entity_id = 2 AND after_json LIKE '%\"locked\":true%'",
      ).first<{ c: number }>()
    )!.c;
    expect(lockAuditsAfter).toBe(lockAuditsBefore + 1);

    const lockedAfterRace = await callAppWithMailEnv('/api/auth/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login: 'staff.a', password: SAMPLE_PASSWORD, login_slug: 'pulikkal', client: 'web' }),
    });
    expect(lockedAfterRace.status).toBe(429);

    await env.DB_CENTRAL.prepare(
      "UPDATE users SET failed_logins = 0, locked_until = NULL WHERE email = 'staff.a@test'",
    ).run();
  });

  it('T-AUTH-19 manages EP-AUTH-11 user ID validation, uniqueness, removal, /api/me reflection, and audit', async () => {
    const staff = await signInAs('staff.a@test', 'web');
    const setUsername = (username: string | null) =>
      SELF.fetch('http://example.com/api/me/username', {
        method: 'PUT',
        headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ username }),
      });

    // Set priya_1
    const r1 = await setUsername('priya_1');
    expect(r1.status).toBe(200);
    expect(await r1.json()).toEqual({ username: 'priya_1' });

    // Set Priya.2 -> lower-cased
    const r2 = await setUsername('Priya.2');
    expect(r2.status).toBe(200);
    expect(await r2.json()).toEqual({ username: 'priya.2' });

    const me1 = await SELF.fetch('http://example.com/api/me', { headers: authHeaders(staff) });
    expect(((await me1.json()) as { username: string | null }).username).toBe('priya.2');

    // Five invalid values -> 400 VALIDATION
    for (const bad of ['abc', 'a'.repeat(21), 'a@b.c', 'has space', 'a-b-c']) {
      const badRes = await setUsername(bad);
      expect(badRes.status, `invalid username "${bad}"`).toBe(400);
      expect(((await badRes.json()) as { error: { code: string } }).error.code).toBe('VALIDATION');
    }

    // Taken by instructor.a -> 409 USERNAME_TAKEN, unchanged
    const taken = await setUsername('instructor.a');
    expect(taken.status).toBe(409);
    expect(((await taken.json()) as { error: { code: string } }).error.code).toBe('USERNAME_TAKEN');

    // Remove -> null
    const removed = await setUsername(null);
    expect(removed.status).toBe(200);
    expect(await removed.json()).toEqual({ username: null });

    const me2 = await SELF.fetch('http://example.com/api/me', { headers: authHeaders(staff) });
    expect(((await me2.json()) as { username: string | null }).username).toBeNull();

    // Signing in with priya.2 or staff.a now fails with 401 BAD_CREDENTIALS
    for (const login of ['priya.2', 'staff.a']) {
      const res = await SELF.fetch('http://example.com/api/auth/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.19' },
        body: JSON.stringify({ login, password: SAMPLE_PASSWORD, login_slug: 'pulikkal', client: 'web' }),
      });
      expect(res.status).toBe(401);
    }

    // Audit rows written
    const auditCount = (
      await env.DB_CENTRAL.prepare(
        "SELECT COUNT(*) AS c FROM admin_audit_log WHERE action = 'auth.username_set' AND entity_id = 2",
      ).first<{ c: number }>()
    )!.c;
    expect(auditCount).toBeGreaterThanOrEqual(3);

    // Restore staff.a username for later tests
    expect((await setUsername('staff.a')).status).toBe(200);
  });

  it('T-AUTH-20 sends reset link only for active users via EP-AUTH-08 while returning identical { ok: true } for all logins', async () => {
    await env.DB_CENTRAL.prepare('DELETE FROM password_resets').run();

    const auditBefore = (
      await env.DB_CENTRAL.prepare(
        "SELECT COUNT(*) AS c FROM admin_audit_log WHERE action = 'auth.password_reset_requested'",
      ).first<{ c: number }>()
    )!.c;

    const logins = ['staff.a@test', 'staff.a', 'nobody@test', 'nobody', 'inactive'];
    const bodies: string[] = [];
    for (const login of logins) {
      const res = await callAppWithMailEnv('/api/auth/forgot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login }),
      });
      expect(res.status).toBe(200);
      bodies.push(await res.text());
    }

    expect(new Set(bodies)).toEqual(new Set(['{"ok":true}']));
    expect(sentEmails).toHaveLength(2);

    const rows = (
      await env.DB_CENTRAL.prepare(
        'SELECT user_id, token_hash, created_at, expires_at FROM password_resets ORDER BY id ASC',
      ).all<{ user_id: number; token_hash: string; created_at: string; expires_at: string }>()
    ).results;
    expect(rows).toHaveLength(2);

    for (let i = 0; i < 2; i += 1) {
      expect(sentEmails[i]!.to).toEqual(['staff.a@test']);
      expect(sentEmails[i]!.subject).toBe('Reset your password - Pulikkal Motor Driving School');
      expect(sentEmails[i]!.text).toContain('http://localhost:5173/reset-password?token=');
      const rawToken = extractTokenFromEmail(sentEmails[i]!.text);
      const expectedHash = await sha256Hex(rawToken);
      expect(rows[i]!.token_hash).toBe(expectedHash);
      expect(rows[i]!.token_hash).not.toBe(rawToken);
      expect(Date.parse(rows[i]!.expires_at) - Date.parse(rows[i]!.created_at)).toBe(30 * 60 * 1000);
    }

    const auditAfter = (
      await env.DB_CENTRAL.prepare(
        "SELECT COUNT(*) AS c FROM admin_audit_log WHERE action = 'auth.password_reset_requested'",
      ).first<{ c: number }>()
    )!.c;
    expect(auditAfter).toBe(auditBefore + 2);
  });

  it('T-AUTH-21 enforces at most 3 reset emails per hour per account independently', async () => {
    await env.DB_CENTRAL.prepare('DELETE FROM password_resets').run();

    for (let i = 0; i < 4; i += 1) {
      const res = await callAppWithMailEnv('/api/auth/forgot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login: 'staff.a' }),
      });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true });
    }
    expect(sentEmails).toHaveLength(3);

    // Another user (instructor.a) still receives 1
    const instRes = await callAppWithMailEnv('/api/auth/forgot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login: 'instructor.a' }),
    });
    expect(instRes.status).toBe(200);
    expect(sentEmails).toHaveLength(4);
    expect(sentEmails[3]!.to).toEqual(['instructor.a@test']);

    // 61 minutes later, staff.a can receive another reset email
    setTestClock(new Date(Date.parse(DEFAULT_TEST_CLOCK) + 61 * 60 * 1000).toISOString());
    const fifthRes = await callAppWithMailEnv('/api/auth/forgot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login: 'staff.a' }),
    });
    expect(fifthRes.status).toBe(200);
    expect(sentEmails).toHaveLength(5);

    // Concurrent burst of 5 forgot requests must still obey the 3/hour atomic cap
    await env.DB_CENTRAL.prepare('DELETE FROM password_resets').run();
    sentEmails = [];
    const burst = await Promise.all(
      Array.from({ length: 5 }, () =>
        callAppWithMailEnv('/api/auth/forgot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ login: 'staff.a' }),
        }),
      ),
    );
    expect(burst.every((r) => r.status === 200)).toBe(true);
    expect(sentEmails).toHaveLength(3);
  });

  it('T-AUTH-22 resets password once, revokes all sessions, clears lock, rejects expired/used/inactive tokens, and handles concurrent reuse', async () => {
    await env.DB_CENTRAL.prepare('DELETE FROM password_resets').run();

    const webSess = await signInAs('staff.a@test', 'web');
    const androidSess = await signInAs('staff.a@test', 'android');

    // Lock staff.a
    const lockUntil = new Date(Date.parse(DEFAULT_TEST_CLOCK) + 15 * 60 * 1000).toISOString();
    await env.DB_CENTRAL.prepare(
      "UPDATE users SET failed_logins = 4, locked_until = ? WHERE email = 'staff.a@test'",
    )
      .bind(lockUntil)
      .run();

    // Generate two tokens for staff.a
    await callAppWithMailEnv('/api/auth/forgot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login: 'staff.a' }),
    });
    await callAppWithMailEnv('/api/auth/forgot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login: 'staff.a' }),
    });
    const token1 = extractTokenFromEmail(sentEmails[0]!.text);
    const token2 = extractTokenFromEmail(sentEmails[1]!.text);

    // Wrong token -> 422 RESET_LINK_INVALID
    const wrongRes = await callAppWithMailEnv('/api/auth/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: 'x'.repeat(32), new_password: 'newpassword123' }),
    });
    expect(wrongRes.status).toBe(422);
    expect(((await wrongRes.json()) as { error: { code: string } }).error.code).toBe('RESET_LINK_INVALID');

    // Short (7) and too long (73) passwords -> 400 VALIDATION
    for (const badPw of ['1234567', 'a'.repeat(73)]) {
      const badRes = await callAppWithMailEnv('/api/auth/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: token1, new_password: badPw }),
      });
      expect(badRes.status).toBe(400);
      expect(((await badRes.json()) as { error: { code: string } }).error.code).toBe('VALIDATION');
    }

    // Valid reset -> 200 { ok: true }, NO Set-Cookie
    const resetAuditBefore = (
      await env.DB_CENTRAL.prepare(
        "SELECT COUNT(*) AS c FROM admin_audit_log WHERE action = 'auth.password_set' AND entity_id = 2",
      ).first<{ c: number }>()
    )!.c;
    const okRes = await callAppWithMailEnv('/api/auth/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: token1, new_password: 'resetPassword99' }),
    });
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get('Set-Cookie')).toBeNull();
    expect(await okRes.json()).toEqual({ ok: true });

    const token1Hash = await sha256Hex(token1);
    const usedRow = await env.DB_CENTRAL.prepare(
      'SELECT used_at FROM password_resets WHERE token_hash = ?',
    )
      .bind(token1Hash)
      .first<{ used_at: string | null }>();
    expect(usedRow?.used_at).not.toBeNull();

    const resetAuditAfter = (
      await env.DB_CENTRAL.prepare(
        "SELECT COUNT(*) AS c FROM admin_audit_log WHERE action = 'auth.password_set' AND entity_id = 2",
      ).first<{ c: number }>()
    )!.c;
    expect(resetAuditAfter).toBe(resetAuditBefore + 1);

    // Reusing token1 -> 422 RESET_LINK_INVALID
    const reuseRes = await callAppWithMailEnv('/api/auth/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: token1, new_password: 'anotherPassword99' }),
    });
    expect(reuseRes.status).toBe(422);
    expect(((await reuseRes.json()) as { error: { code: string } }).error.code).toBe('RESET_LINK_INVALID');

    // Both old sessions revoked
    expect((await SELF.fetch('http://example.com/api/me', { headers: authHeaders(webSess) })).status).toBe(401);
    expect((await SELF.fetch('http://example.com/api/me', { headers: authHeaders(androidSess) })).status).toBe(401);

    // Lock cleared, new password signs in, old password fails
    const userState = await env.DB_CENTRAL.prepare(
      "SELECT failed_logins, locked_until FROM users WHERE email = 'staff.a@test'",
    ).first<{ failed_logins: number; locked_until: string | null }>();
    expect(userState?.failed_logins).toBe(0);
    expect(userState?.locked_until).toBeNull();

    const newLogin = await callAppWithMailEnv('/api/auth/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login: 'staff.a', password: 'resetPassword99', login_slug: 'pulikkal', client: 'web' }),
    });
    expect(newLogin.status).toBe(200);

    const oldLogin = await callAppWithMailEnv('/api/auth/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login: 'staff.a', password: SAMPLE_PASSWORD, login_slug: 'pulikkal', client: 'web' }),
    });
    expect(oldLogin.status).toBe(401);

    // Concurrent race on a fresh token: only 1 of 2 succeeds
    await callAppWithMailEnv('/api/auth/forgot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login: 'staff.a' }),
    });
    const raceToken = extractTokenFromEmail(sentEmails[2]!.text);
    const [raceA, raceB] = await Promise.all([
      callAppWithMailEnv('/api/auth/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: raceToken, new_password: SAMPLE_PASSWORD }),
      }),
      callAppWithMailEnv('/api/auth/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: raceToken, new_password: SAMPLE_PASSWORD }),
      }),
    ]);
    expect([raceA.status, raceB.status].sort()).toEqual([200, 422]);

    // Token2 expired 30m+1s later -> 422 RESET_LINK_INVALID
    setTestClock(new Date(Date.parse(DEFAULT_TEST_CLOCK) + 30 * 60 * 1000 + 1000).toISOString());
    const expRes = await callAppWithMailEnv('/api/auth/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: token2, new_password: 'expiredPassword99' }),
    });
    expect(expRes.status).toBe(422);
    expect(((await expRes.json()) as { error: { code: string } }).error.code).toBe('RESET_LINK_INVALID');

    // Token of a user deactivated after requesting -> 422 RESET_LINK_INVALID
    setTestClock(DEFAULT_TEST_CLOCK);
    await env.DB_CENTRAL.prepare('DELETE FROM password_resets').run();
    await callAppWithMailEnv('/api/auth/forgot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login: 'staff.b' }),
    });
    const staffBToken = extractTokenFromEmail(sentEmails[3]!.text);
    await env.DB_CENTRAL.prepare("UPDATE users SET active = 0 WHERE email = 'staff.b@test'").run();
    const inactiveReset = await callAppWithMailEnv('/api/auth/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: staffBToken, new_password: 'shouldFail99' }),
    });
    expect(inactiveReset.status).toBe(422);
    expect(((await inactiveReset.json()) as { error: { code: string } }).error.code).toBe('RESET_LINK_INVALID');
    await env.DB_CENTRAL.prepare("UPDATE users SET active = 1 WHERE email = 'staff.b@test'").run();
  });

  it('T-AUTH-23 sets first password without current_password and revokes other sessions when changing password', async () => {
    const owner = await signInAs('owner@test', 'web');
    const createRes = await SELF.fetch('http://example.com/api/admin/users', {
      method: 'POST',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        email: 'firstpw@test',
        name: 'First PW',
        role: 'staff',
        branch_id: 1,
      }),
    });
    expect(createRes.status).toBe(200);

    const firstSess = await signInAs('firstpw@test', 'web');
    const meBefore = await SELF.fetch('http://example.com/api/me', { headers: authHeaders(firstSess) });
    expect(((await meBefore.json()) as { has_password: boolean }).has_password).toBe(false);

    // Set initial password with no current_password
    const setFirst = await SELF.fetch('http://example.com/api/me/password', {
      method: 'PUT',
      headers: authHeaders(firstSess, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ new_password: 'initialPassword1' }),
    });
    expect(setFirst.status).toBe(200);
    const meAfter = await SELF.fetch('http://example.com/api/me', { headers: authHeaders(firstSess) });
    expect(((await meAfter.json()) as { has_password: boolean }).has_password).toBe(true);

    // Staff with 2 web sessions
    const sess1 = await signInAs('staff.a@test', 'web');
    const sess2 = await signInAs('staff.a@test', 'web');

    // Wrong current_password -> 403 WRONG_PASSWORD
    const wrongCur = await SELF.fetch('http://example.com/api/me/password', {
      method: 'PUT',
      headers: authHeaders(sess1, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ current_password: 'wrong-current', new_password: 'changedPass123' }),
    });
    expect(wrongCur.status).toBe(403);
    expect(((await wrongCur.json()) as { error: { code: string } }).error.code).toBe('WRONG_PASSWORD');

    // Missing current_password -> 403 WRONG_PASSWORD
    const missingCur = await SELF.fetch('http://example.com/api/me/password', {
      method: 'PUT',
      headers: authHeaders(sess1, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ new_password: 'changedPass123' }),
    });
    expect(missingCur.status).toBe(403);
    expect(((await missingCur.json()) as { error: { code: string } }).error.code).toBe('WRONG_PASSWORD');

    // Right current_password -> 200, revokes sess2, keeps sess1 alive, audits auth.password_set
    const pwAuditBefore = (
      await env.DB_CENTRAL.prepare(
        "SELECT COUNT(*) AS c FROM admin_audit_log WHERE action = 'auth.password_set'",
      ).first<{ c: number }>()
    )!.c;
    const changeOk = await SELF.fetch('http://example.com/api/me/password', {
      method: 'PUT',
      headers: authHeaders(sess1, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ current_password: SAMPLE_PASSWORD, new_password: 'changedPass123' }),
    });
    expect(changeOk.status).toBe(200);
    expect((await SELF.fetch('http://example.com/api/me', { headers: authHeaders(sess1) })).status).toBe(200);
    expect((await SELF.fetch('http://example.com/api/me', { headers: authHeaders(sess2) })).status).toBe(401);

    const pwAuditAfter = (
      await env.DB_CENTRAL.prepare(
        "SELECT COUNT(*) AS c FROM admin_audit_log WHERE action = 'auth.password_set'",
      ).first<{ c: number }>()
    )!.c;
    expect(pwAuditAfter).toBe(pwAuditBefore + 1);

    // New password signs in via EP-AUTH-07
    const newPwLogin = await callAppWithMailEnv('/api/auth/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login: 'staff.a', password: 'changedPass123', login_slug: 'pulikkal', client: 'web' }),
    });
    expect(newPwLogin.status).toBe(200);

    // Restore original password so later tests keep SAMPLE_PASSWORD
    const restore = await SELF.fetch('http://example.com/api/me/password', {
      method: 'PUT',
      headers: authHeaders(sess1, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ current_password: 'changedPass123', new_password: SAMPLE_PASSWORD }),
    });
    expect(restore.status).toBe(200);
  });

  it('T-AUTH-24 allows all four roles on EP-AUTH-10 and EP-AUTH-11, refuses unauthenticated, and allows public EP-AUTH-07..09 without session', async () => {
    for (const [email, origUsername] of [
      ['owner@test', 'owner'],
      ['staff.a@test', 'staff.a'],
      ['instructor.a@test', 'instructor.a'],
      ['vehicle.a@test', 'vehicle.a'],
    ] as const) {
      const sess = await signInAs(email, 'web');
      const uRes = await SELF.fetch('http://example.com/api/me/username', {
        method: 'PUT',
        headers: authHeaders(sess, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ username: origUsername }),
      });
      expect(uRes.status, `${email} EP-AUTH-11`).toBe(200);

      const pRes = await SELF.fetch('http://example.com/api/me/password', {
        method: 'PUT',
        headers: authHeaders(sess, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ current_password: SAMPLE_PASSWORD, new_password: SAMPLE_PASSWORD }),
      });
      expect(pRes.status, `${email} EP-AUTH-10`).toBe(200);
    }

    // Unauthenticated -> 401
    expect(
      (
        await SELF.fetch('http://example.com/api/me/password', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ new_password: 'password123' }),
        })
      ).status,
    ).toBe(401);
    expect(
      (
        await SELF.fetch('http://example.com/api/me/username', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: 'somebody' }),
        })
      ).status,
    ).toBe(401);

    // Public EP-AUTH-07, 08, 09 answer without session
    expect(
      (
        await callAppWithMailEnv('/api/auth/password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ login: 'owner', password: SAMPLE_PASSWORD, login_slug: 'admin', client: 'web' }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await callAppWithMailEnv('/api/auth/forgot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ login: 'nobody' }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await callAppWithMailEnv('/api/auth/reset', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: 'z'.repeat(32), new_password: 'password123' }),
        })
      ).status,
    ).toBe(422);
  });

  it('T-AUTH-25 returns 200 { ok: true } and keeps DB + audit rows when Resend returns 500, throws, or key is unset', async () => {
    await env.DB_CENTRAL.prepare('DELETE FROM password_resets').run();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      const auditBefore = (
        await env.DB_CENTRAL.prepare(
          "SELECT COUNT(*) AS c FROM admin_audit_log WHERE action = 'auth.password_reset_requested' AND entity_id = 2",
        ).first<{ c: number }>()
      )!.c;

      // 1. Resend 500
      resendBehavior = '500';
      const r500 = await callAppWithMailEnv('/api/auth/forgot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login: 'staff.a' }),
      });
      expect(r500.status).toBe(200);
      expect(await r500.json()).toEqual({ ok: true });

      // 2. Fetch throws
      resendBehavior = 'throw';
      const rThrow = await callAppWithMailEnv('/api/auth/forgot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login: 'staff.a' }),
      });
      expect(rThrow.status).toBe(200);
      expect(await rThrow.json()).toEqual({ ok: true });

      // 3. RESEND_API_KEY unset
      resendBehavior = 'ok';
      const rNoKey = await callAppWithMailEnv(
        '/api/auth/forgot',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ login: 'staff.a' }),
        },
        { RESEND_API_KEY: undefined },
      );
      expect(rNoKey.status).toBe(200);
      expect(await rNoKey.json()).toEqual({ ok: true });

      const rows = (
        await env.DB_CENTRAL.prepare('SELECT token_hash FROM password_resets WHERE user_id = 2').all<{
          token_hash: string;
        }>()
      ).results;
      expect(rows).toHaveLength(3);

      const auditAfter = (
        await env.DB_CENTRAL.prepare(
          "SELECT COUNT(*) AS c FROM admin_audit_log WHERE action = 'auth.password_reset_requested' AND entity_id = 2",
        ).first<{ c: number }>()
      )!.c;
      expect(auditAfter).toBe(auditBefore + 3);

      const allLogs = [
        ...errorSpy.mock.calls.flat().map(String),
        ...warnSpy.mock.calls.flat().map(String),
      ].join('\n');
      expect(allLogs).toContain('Resend email failed with status 500');
      expect(allLogs).toContain('Resend email fetch error');
      expect(allLogs).toContain('RESEND_API_KEY is not configured');
      expect(allLogs).not.toContain('reset-password?token=');
      expect(allLogs).not.toContain('stub-resend-test-key');
    } finally {
      errorSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });

  it('T-AUTH-26 verifies PBKDF2 format, distinct salts, zero secret leakage in responses/audit, and 8..72 length bounds', async () => {
    const dbHashes = (
      await env.DB_CENTRAL.prepare(
        "SELECT email, password_hash FROM users WHERE email IN ('owner@test', 'staff.a@test')",
      ).all<{ email: string; password_hash: string }>()
    ).results;
    expect(dbHashes).toHaveLength(2);
    expect(dbHashes[0]!.password_hash).not.toBe(dbHashes[1]!.password_hash);
    for (const row of dbHashes) {
      const parts = row.password_hash.split('$');
      expect(parts).toHaveLength(4);
      expect(parts[0]).toBe('pbkdf2');
      expect(parts[1]).toBe('100000');
      expect(atob(parts[2]!).length).toBe(16);
      expect(atob(parts[3]!).length).toBe(32);
    }

    const owner = await signInAs('owner@test', 'web');
    await env.DB_CENTRAL.prepare('DELETE FROM password_resets').run();
    sentEmails = [];
    await callAppWithMailEnv('/api/auth/forgot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login: 'owner' }),
    });
    const issuedResetToken = extractTokenFromEmail(sentEmails[0]!.text);

    const loginText = await (
      await callAppWithMailEnv('/api/auth/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login: 'owner', password: SAMPLE_PASSWORD, login_slug: 'admin', client: 'web' }),
      })
    ).text();
    const changePwText = await (
      await SELF.fetch('http://example.com/api/me/password', {
        method: 'PUT',
        headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ current_password: SAMPLE_PASSWORD, new_password: SAMPLE_PASSWORD }),
      })
    ).text();
    const createUserText = await (
      await SELF.fetch('http://example.com/api/admin/users', {
        method: 'POST',
        headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ email: 'leakcheck@test', name: 'Leak Check', role: 'staff', branch_id: 1 }),
      })
    ).text();
    const createdId = (JSON.parse(createUserText) as { id: number }).id;
    const patchUserText = await (
      await SELF.fetch(`http://example.com/api/admin/users/${createdId}`, {
        method: 'PATCH',
        headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ name: 'Leak Check Updated' }),
      })
    ).text();
    const meText = await (await SELF.fetch('http://example.com/api/me', { headers: authHeaders(owner) })).text();
    const usersText = await (
      await SELF.fetch('http://example.com/api/admin/users', { headers: authHeaders(owner) })
    ).text();
    const auditText = await (
      await SELF.fetch('http://example.com/api/admin/audit', { headers: authHeaders(owner) })
    ).text();

    for (const blob of [meText, loginText, changePwText, createUserText, patchUserText, usersText, auditText]) {
      expect(blob).not.toContain('pbkdf2$');
      expect(blob).not.toContain(SAMPLE_PASSWORD);
      expect(blob).not.toContain('password_hash');
      expect(blob).not.toContain(issuedResetToken);
    }

    // 7 and 73 characters refused by EP-AUTH-10
    for (const badPw of ['1234567', 'z'.repeat(73)]) {
      const res = await SELF.fetch('http://example.com/api/me/password', {
        method: 'PUT',
        headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ current_password: SAMPLE_PASSWORD, new_password: badPw }),
      });
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: { code: string } }).error.code).toBe('VALIDATION');
    }
  });

  it('V-25 runs 10 sequential password sign-ins at 100,000 PBKDF2 iterations in Workers runtime', async () => {
    const times: number[] = [];
    for (let i = 0; i < 10; i += 1) {
      const start = performance.now();
      const res = await callAppWithMailEnv('/api/auth/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          login: 'owner',
          password: SAMPLE_PASSWORD,
          login_slug: 'admin',
          client: 'web',
        }),
      });
      const elapsedMs = performance.now() - start;
      expect(res.status).toBe(200);
      times.push(elapsedMs);
    }
    const avg = times.reduce((a, b) => a + b, 0) / times.length;
    const max = Math.max(...times);
    console.info(`[V-25] 10 password logins (100k PBKDF2-SHA-256): avg=${avg.toFixed(1)}ms max=${max.toFixed(1)}ms min=${Math.min(...times).toFixed(1)}ms`);
    expect(times).toHaveLength(10);
  });
});
