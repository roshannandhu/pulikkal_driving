import { env, SELF } from 'cloudflare:test';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../../src/index';
import type { Env } from '../../src/env';
import { resetMailTokenCacheForTests } from '../../src/lib/mail';
import { sha256Hex } from '../../src/lib/session';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { authHeaders, SAMPLE_PASSWORD, seedTestDatabases, signInAs } from '../seed';
import {
  answerFakeGmail,
  FAKE_ACCESS_TOKEN,
  FAKE_GMAIL_ENV,
  newFakeGmail,
  type FakeGmail,
  type SentEmail,
} from './fake-gmail';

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
    ...FAKE_GMAIL_ENV,
    AUTH_RATE_LIMIT: undefined,
    ...overrides,
  };
  return app.fetch(new Request(`http://example.com${path}`, init), testEnv);
}

describe('Password sign-in, user ID, and password reset (Stage B12, D-115)', () => {
  let activeKey: TestKeyMaterial;
  let gmail: FakeGmail;
  /** The emails the fake Gmail took: the same array as `gmail.sent`, so it is emptied, never replaced. */
  let sentEmails: SentEmail[];

  beforeAll(async () => {
    await seedTestDatabases(env);
    activeKey = await generateSigningKey('pw-google-kid-1');
  });

  beforeEach(() => {
    setTestClock(DEFAULT_TEST_CLOCK);
    resetMailTokenCacheForTests();
    gmail = newFakeGmail();
    sentEmails = gmail.sent;
    const originalFetch = globalThis.fetch.bind(globalThis);
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);
      if (url === GOOGLE_CERTS_URL) {
        return new Response(JSON.stringify({ keys: [activeKey.publicJwk] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' },
        });
      }
      return answerFakeGmail(gmail, url, init) ?? originalFetch(input, init);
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
      must_change_password: boolean;
    };
    expect(ownerBody.branches.map((b) => b.slug)).toEqual(['pulikkal', 'branch2']);
    expect(ownerBody.username).toBe('owner');
    expect(ownerBody.has_password).toBe(true);
    // Since stage B12a (D-121) the answer always carries the flag; a seed user has it false.
    expect(ownerBody.must_change_password).toBe(false);

    const staffMe = await SELF.fetch('http://example.com/api/me', { headers: authHeaders(staff) });
    expect(staffMe.status).toBe(200);
    const staffBody = (await staffMe.json()) as {
      branches: { slug: string }[];
      username: string | null;
      has_password: boolean;
      must_change_password: boolean;
    };
    expect(staffBody.branches.map((b) => b.slug)).toEqual(['pulikkal']);
    expect(staffBody.username).toBe('staff.a');
    expect(staffBody.has_password).toBe(true);
    expect(staffBody.must_change_password).toBe(false);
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
        phone: '9847055541', // D-149: the login's staff record is made with it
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

  it('T-AUTH-17 signs in on every login page (D-145) and refuses a switched-off account only after password verification', async () => {
    const post = (body: Record<string, unknown>) =>
      SELF.fetch('http://example.com/api/auth/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.17' },
        body: JSON.stringify(body),
      });

    // staff.a on the other branch's page -> signed in, placed in their own branch
    const r1 = await post({ login: 'staff.a', password: SAMPLE_PASSWORD, login_slug: 'branch2', client: 'web' });
    expect(r1.status).toBe(200);
    expect(r1.headers.get('Set-Cookie') ?? '').toContain('sid=');
    expect(((await r1.json()) as { home: string }).home).toBe('/b/pulikkal');

    // staff.a on the owner's page -> signed in, placed in their own branch
    const r2 = await post({ login: 'staff.a', password: SAMPLE_PASSWORD, login_slug: 'admin', client: 'web' });
    expect(r2.status).toBe(200);
    expect(r2.headers.get('Set-Cookie') ?? '').toContain('sid=');
    expect(((await r2.json()) as { home: string }).home).toBe('/b/pulikkal');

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
    sentEmails.length = 0;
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
        phone: '9847055542', // D-149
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

  it('T-AUTH-25 returns 200 { ok: true } and keeps DB + audit rows when the Gmail token call or the send fails, the fetch throws, or the refresh token is unset; one access token serves two sends', async () => {
    await env.DB_CENTRAL.prepare('DELETE FROM password_resets').run();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      const auditBefore = (
        await env.DB_CENTRAL.prepare(
          "SELECT COUNT(*) AS c FROM admin_audit_log WHERE action = 'auth.password_reset_requested' AND entity_id = 2",
        ).first<{ c: number }>()
      )!.c;

      const forgot = async (overrides: Partial<Env> = {}) => {
        const res = await callAppWithMailEnv(
          '/api/auth/forgot',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ login: 'staff.a' }),
          },
          overrides,
        );
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ ok: true });
      };

      // 1. The token endpoint answers 500
      gmail.behavior = 'token500';
      await forgot();

      // 2. It answers a token, and the send answers 500
      gmail.behavior = 'send500';
      await forgot();
      expect(gmail.tokenCalls).toBe(2);

      // 3. The fetch throws
      gmail.behavior = 'throw';
      await forgot();

      // 4. GMAIL_REFRESH_TOKEN unset. An account gets three emails an hour, so the clock moves on 61 minutes.
      setTestClock(new Date(Date.parse(DEFAULT_TEST_CLOCK) + 61 * 60 * 1000).toISOString());
      gmail.behavior = 'ok';
      await forgot({ GMAIL_REFRESH_TOKEN: undefined });
      expect(gmail.tokenCalls).toBe(2);
      expect(sentEmails).toHaveLength(0);

      // 5. Two good sends: the token of step 2 is over an hour old, so one new token is asked for, and reused.
      await forgot();
      await forgot();
      expect(sentEmails).toHaveLength(2);
      expect(gmail.tokenCalls).toBe(3);

      const rows = (
        await env.DB_CENTRAL.prepare('SELECT token_hash FROM password_resets WHERE user_id = 2').all<{
          token_hash: string;
        }>()
      ).results;
      expect(rows).toHaveLength(6);

      const auditAfter = (
        await env.DB_CENTRAL.prepare(
          "SELECT COUNT(*) AS c FROM admin_audit_log WHERE action = 'auth.password_reset_requested' AND entity_id = 2",
        ).first<{ c: number }>()
      )!.c;
      expect(auditAfter).toBe(auditBefore + 6);

      // Each failure is one log line that starts with the request ID.
      const allLogs = [
        ...errorSpy.mock.calls.flat().map(String),
        ...warnSpy.mock.calls.flat().map(String),
      ].join('\n');
      expect(allLogs).toMatch(/^\[[\w-]+\] Gmail token request failed with status 500$/m);
      expect(allLogs).toMatch(/^\[[\w-]+\] Gmail send failed with status 500$/m);
      expect(allLogs).toMatch(/^\[[\w-]+\] Gmail fetch error: Error$/m);
      expect(allLogs).toMatch(/^\[[\w-]+\] Mail not sent: .*GMAIL_REFRESH_TOKEN is not configured$/m);
      expect(allLogs).not.toContain('reset-password?token=');
      expect(allLogs).not.toContain(FAKE_ACCESS_TOKEN);
      expect(allLogs).not.toContain(FAKE_GMAIL_ENV.GMAIL_REFRESH_TOKEN);
      expect(allLogs).not.toContain(FAKE_GMAIL_ENV.GMAIL_CLIENT_SECRET);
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
    sentEmails.length = 0;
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
        body: JSON.stringify({ email: 'leakcheck@test', name: 'Leak Check', role: 'staff', branch_id: 1, phone: '9847055543' }),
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

  // ---------------------------------------------------------------------------------------------
  // Stage B12a (D-121): the Super Admin sets a starting password and can reset it; the person is
  // then asked to choose their own. T-AUTH-27 to T-AUTH-31 (docs/13 section 4).
  // ---------------------------------------------------------------------------------------------

  const JSON_HEADERS = { 'Content-Type': 'application/json' };
  const OWN_PASSWORD_TEXT = 'Use "Password" in your profile menu for your own account.';
  const LOCK_MS = 15 * 60 * 1000;

  type Session = { cookie?: string; token?: string };
  type ErrorBody = { error: { code: string; fields?: Record<string, string> } };
  interface UserPasswordRow {
    id: number;
    name: string;
    password_hash: string | null;
    password_set_at: string | null;
    must_change_password: number;
    failed_logins: number;
    locked_until: string | null;
  }
  interface AuditRow {
    action: string;
    actor_id: number | null;
    entity_id: number | null;
    summary: string;
    before_json: string | null;
    after_json: string | null;
  }

  /** EP-AUTH-07 on the web login page of `pulikkal`, without the per-IP limit of the test worker. */
  const passwordSignIn = (login: string, password: string) =>
    callAppWithMailEnv('/api/auth/password', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ login, password, login_slug: 'pulikkal', client: 'web' }),
    });

  /** The cookie session a web sign-in answered with. */
  const sessionOf = (res: Response): Session => ({
    cookie: /(sid=[^;]+)/.exec(res.headers.get('Set-Cookie') ?? '')?.[1],
  });

  const call = (session: Session, method: string, path: string, body?: unknown) =>
    SELF.fetch(`http://example.com${path}`, {
      method,
      headers: authHeaders(session, body === undefined ? {} : JSON_HEADERS),
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  const getMe = async (session: Session) => {
    const res = await call(session, 'GET', '/api/me');
    return {
      status: res.status,
      body: (await res.json()) as { has_password?: boolean; must_change_password?: boolean },
    };
  };

  const errorOf = async (res: Response) => ((await res.json()) as ErrorBody).error;

  const userRow = (email: string) =>
    env.DB_CENTRAL.prepare(
      `SELECT id, name, password_hash, password_set_at, must_change_password, failed_logins, locked_until
       FROM users WHERE email = ?`,
    )
      .bind(email)
      .first<UserPasswordRow>();

  const maxAuditId = async () =>
    (await env.DB_CENTRAL.prepare('SELECT COALESCE(MAX(id), 0) AS m FROM admin_audit_log').first<{ m: number }>())!.m;

  const auditSince = async (afterId: number, actionPrefix: string) =>
    (
      await env.DB_CENTRAL.prepare(
        `SELECT action, actor_id, entity_id, summary, before_json, after_json
         FROM admin_audit_log WHERE id > ? AND action LIKE ? ORDER BY id`,
      )
        .bind(afterId, `${actionPrefix}%`)
        .all<AuditRow>()
    ).results;

  const addUser = (owner: Session, email: string, name: string, password?: string) =>
    call(owner, 'POST', '/api/admin/users', {
      email,
      name,
      role: 'staff',
      branch_id: 1,
      phone: '9847055544', // D-149
      ...(password === undefined ? {} : { password }),
    });

  /** Five wrong passwords in a row lock password sign-in for the account (T-AUTH-18). */
  const lockByWrongPasswords = async (email: string) => {
    await env.DB_CENTRAL.prepare('UPDATE users SET failed_logins = 0, locked_until = NULL WHERE email = ?')
      .bind(email)
      .run();
    for (let i = 0; i < 5; i += 1) {
      expect((await passwordSignIn(email, 'wrong-pass')).status).toBe(401);
    }
    expect((await userRow(email))!.locked_until).not.toBeNull();
  };

  it('T-AUTH-27 adds a user with a starting password, who signs in with it and is asked to choose their own; without one nothing changes', async () => {
    const owner = await signInAs('owner@test', 'web');
    const auditStart = await maxAuditId();

    // With a starting password: the answer says `starting` and holds neither the password nor a hash.
    const createRes = await addUser(owner, 'start.one@test', 'Start One', 'start-1234');
    expect(createRes.status).toBe(200);
    const createText = await createRes.text();
    expect(JSON.parse(createText)).toMatchObject({
      email: 'start.one@test',
      password_state: 'starting',
      locked: false,
    });
    expect(createText).not.toContain('start-1234');
    expect(createText).not.toContain('pbkdf2$');

    const row = await userRow('start.one@test');
    const parts = row!.password_hash!.split('$');
    expect(parts).toHaveLength(4);
    expect(parts.slice(0, 2)).toEqual(['pbkdf2', '100000']);
    expect(atob(parts[2]!).length).toBe(16);
    expect(atob(parts[3]!).length).toBe(32);
    expect(row!.password_set_at).toBe('2026-12-20T04:30:00.000Z');
    expect(row!.must_change_password).toBe(1);

    const signIn = await passwordSignIn('start.one@test', 'start-1234');
    expect(signIn.status).toBe(200);
    expect((await getMe(sessionOf(signIn))).body).toMatchObject({
      has_password: true,
      must_change_password: true,
    });

    // Without one: as before D-121. No password, so no password signs in.
    const plainRes = await addUser(owner, 'start.two@test', 'Start Two');
    expect(plainRes.status).toBe(200);
    expect(await plainRes.json()).toMatchObject({ password_state: 'none', locked: false });
    expect(await userRow('start.two@test')).toMatchObject({
      password_hash: null,
      password_set_at: null,
      must_change_password: 0,
    });
    const refused = await passwordSignIn('start.two@test', 'anything-at-all');
    expect(refused.status).toBe(401);
    expect((await errorOf(refused)).code).toBe('BAD_CREDENTIALS');

    // 7 and 73 characters: refused on the field, and no user is made.
    for (const bad of ['1234567', 'p'.repeat(73)]) {
      const badRes = await addUser(owner, 'start.three@test', 'Start Three', bad);
      expect(badRes.status).toBe(400);
      const error = await errorOf(badRes);
      expect(error.code).toBe('VALIDATION');
      expect(error.fields?.password).toBeTruthy();
    }
    expect(await userRow('start.three@test')).toBeNull();

    // The two user.create rows say whether a starting password was given, never which.
    const createRows = await auditSince(auditStart, 'user.create');
    expect(
      createRows.map((r) => (JSON.parse(r.after_json!) as { starting_password: boolean }).starting_password),
    ).toEqual([true, false]);
    expect(JSON.stringify(createRows)).not.toContain('start-1234');
    expect(JSON.stringify(createRows)).not.toContain('pbkdf2$');
  });

  it('T-AUTH-28 resets a password as the Super Admin: it unlocks, signs the person out everywhere and marks the password as starting', async () => {
    const webSess = await signInAs('staff.a@test', 'web');
    const androidSess = await signInAs('staff.a@test', 'android');
    await lockByWrongPasswords('staff.a@test');
    const whileLocked = await passwordSignIn('staff.a@test', SAMPLE_PASSWORD);
    expect(whileLocked.status).toBe(429);
    expect((await errorOf(whileLocked)).code).toBe('ACCOUNT_LOCKED');

    const owner = await signInAs('owner@test', 'web');
    const staffBefore = await userRow('staff.a@test');
    const firstStart = await maxAuditId();

    // 1. Only `new_password`.
    const first = await call(owner, 'PATCH', '/api/admin/users/2', { new_password: 'office-3456' });
    expect(first.status).toBe(200);
    const firstText = await first.text();
    expect(JSON.parse(firstText)).toMatchObject({ id: 2, password_state: 'starting', locked: false });
    expect(firstText).not.toContain('office-3456');
    expect(firstText).not.toContain('pbkdf2$');

    const afterFirst = await userRow('staff.a@test');
    expect(afterFirst).toMatchObject({ failed_logins: 0, locked_until: null, must_change_password: 1 });
    expect(afterFirst!.password_hash).not.toBe(staffBefore!.password_hash);

    for (const oldSession of [webSess, androidSess]) {
      const res = await call(oldSession, 'GET', '/api/me');
      expect(res.status).toBe(401);
      expect((await errorOf(res)).code).toBe('UNAUTHENTICATED');
    }

    // The new password signs in at once (the lock is gone); the old one does not.
    expect((await passwordSignIn('staff.a@test', 'office-3456')).status).toBe(200);
    const withOld = await passwordSignIn('staff.a@test', SAMPLE_PASSWORD);
    expect(withOld.status).toBe(401);
    expect((await errorOf(withOld)).code).toBe('BAD_CREDENTIALS');

    // One user.password_set row with the owner as actor, and no user.update row beside it.
    expect(await auditSince(firstStart, 'user.')).toEqual([
      {
        action: 'user.password_set',
        actor_id: 1,
        entity_id: 2,
        summary: `Set a starting password for ${staffBefore!.name} (staff.a@test)`,
        before_json: null,
        after_json: null,
      },
    ]);

    // 2. `new_password` with another field: both rows, one batch.
    const secondStart = await maxAuditId();
    const second = await call(owner, 'PATCH', '/api/admin/users/2', {
      new_password: 'office-7890',
      name: 'Priya K',
    });
    expect(second.status).toBe(200);
    expect(await second.json()).toMatchObject({ name: 'Priya K', password_state: 'starting', locked: false });
    const secondRows = await auditSince(secondStart, 'user.');
    expect(secondRows.map((r) => r.action).sort()).toEqual(['user.password_set', 'user.update']);
    expect(JSON.stringify(secondRows)).not.toContain('office-7890');
    expect((await passwordSignIn('staff.a@test', 'office-7890')).status).toBe(200);

    // 3. Seven characters: refused on the field, and nothing changes.
    const beforeThird = await userRow('staff.a@test');
    const thirdStart = await maxAuditId();
    const third = await call(owner, 'PATCH', '/api/admin/users/2', { new_password: '1234567' });
    expect(third.status).toBe(400);
    const thirdError = await errorOf(third);
    expect(thirdError.code).toBe('VALIDATION');
    expect(thirdError.fields?.new_password).toBeTruthy();
    expect(await userRow('staff.a@test')).toEqual(beforeThird);
    expect(await maxAuditId()).toBe(thirdStart);
  });

  it('T-AUTH-29 lets only a Super Admin set a password, and never their own through EP-ADM-06', async () => {
    const owner = await signInAs('owner@test', 'web');
    const ownerSessions = async () =>
      (
        await env.DB_CENTRAL.prepare(
          'SELECT COUNT(*) AS c FROM sessions WHERE user_id = 1 AND revoked_at IS NULL',
        ).first<{ c: number }>()
      )!.c;
    const ownerBefore = await userRow('owner@test');
    const sessionsBefore = await ownerSessions();
    const auditStart = await maxAuditId();

    // The owner's own account: refused with the text of the field, and nothing is written.
    const own = await call(owner, 'PATCH', '/api/admin/users/1', { new_password: 'office-3456' });
    expect(own.status).toBe(400);
    expect(await errorOf(own)).toMatchObject({
      code: 'VALIDATION',
      fields: { new_password: OWN_PASSWORD_TEXT },
    });
    expect(await userRow('owner@test')).toEqual(ownerBefore);
    expect(await ownerSessions()).toBe(sessionsBefore);
    expect(await maxAuditId()).toBe(auditStart);
    expect((await call(owner, 'GET', '/api/me')).status).toBe(200);

    // Branch Staff, Instructor and Vehicle In-charge: FORBIDDEN on EP-ADM-06 and on EP-ADM-05.
    const targetBefore = await userRow('instructor.a@test');
    for (const email of ['staff.a@test', 'instructor.a@test', 'vehicle.a@test']) {
      const session = await signInAs(email, 'web');
      const patch = await call(session, 'PATCH', '/api/admin/users/3', { new_password: 'office-3456' });
      expect(patch.status).toBe(403);
      expect((await errorOf(patch)).code).toBe('FORBIDDEN');
      const post = await addUser(session, 'sneaky@test', 'Sneaky', 'start-1234');
      expect(post.status).toBe(403);
      expect((await errorOf(post)).code).toBe('FORBIDDEN');
    }
    expect(await userRow('instructor.a@test')).toEqual(targetBefore);
    expect(await userRow('sneaky@test')).toBeNull();
    expect(await auditSince(auditStart, 'user.')).toEqual([]);
  });

  it('T-AUTH-30 lets the person choose their own password once with no current password; a reset by the emailed link clears the flag too', async () => {
    const owner = await signInAs('owner@test', 'web');
    expect((await addUser(owner, 'choose.a@test', 'Choose A', 'start-1234')).status).toBe(200);
    expect((await addUser(owner, 'choose.b@test', 'Choose B', 'start-5678')).status).toBe(200);
    expect((await addUser(owner, 'choose.c@test', 'Choose C', 'start-9012')).status).toBe(200);

    // The first user: two sessions by password sign-in and one by Google.
    const session1 = sessionOf(await passwordSignIn('choose.a@test', 'start-1234'));
    const session2 = sessionOf(await passwordSignIn('choose.a@test', 'start-1234'));
    const googleRes = await SELF.fetch('http://example.com/api/auth/google', {
      method: 'POST',
      headers: { ...JSON_HEADERS, 'CF-Connecting-IP': '198.51.100.230' },
      body: JSON.stringify({
        credential: await signGoogleJwt(activeKey, { email: 'choose.a@test', name: 'Choose A' }),
        login_slug: 'pulikkal',
        client: 'web',
      }),
    });
    expect(googleRes.status).toBe(200);
    const googleSession = sessionOf(googleRes);

    // The flag is the person's, whichever way they signed in.
    expect((await getMe(googleSession)).body.must_change_password).toBe(true);
    expect((await getMe(session1)).body.must_change_password).toBe(true);

    // The server refuses nothing while the flag is set (docs/12 section 4).
    expect((await call(session1, 'PUT', '/api/me/username', { username: 'choose.a' })).status).toBe(200);

    // Choosing their own: no current password, the flag goes, the other sessions are revoked.
    const auditStart = await maxAuditId();
    const choose = await call(session1, 'PUT', '/api/me/password', { new_password: 'my-own-5678' });
    expect(choose.status).toBe(200);
    expect(await choose.json()).toEqual({ ok: true });
    expect((await userRow('choose.a@test'))!.must_change_password).toBe(0);
    expect((await call(session2, 'GET', '/api/me')).status).toBe(401);
    expect((await call(googleSession, 'GET', '/api/me')).status).toBe(401);
    expect(await getMe(session1)).toMatchObject({ status: 200, body: { must_change_password: false } });
    expect(await auditSince(auditStart, 'auth.password_set')).toHaveLength(1);
    expect((await passwordSignIn('choose.a@test', 'my-own-5678')).status).toBe(200);
    expect((await passwordSignIn('choose.a@test', 'start-1234')).status).toBe(401);

    // Once more with `new_password` only: the current password is asked for again.
    const again = await call(session1, 'PUT', '/api/me/password', { new_password: 'another-9012' });
    expect(again.status).toBe(403);
    expect((await errorOf(again)).code).toBe('WRONG_PASSWORD');

    // While the flag is set, a `current_password` that is sent is not checked (docs/05 EP-AUTH-10).
    const sessionC = sessionOf(await passwordSignIn('choose.c@test', 'start-9012'));
    const ignored = await call(sessionC, 'PUT', '/api/me/password', {
      current_password: 'not-the-starting-one',
      new_password: 'my-own-3456',
    });
    expect(ignored.status).toBe(200);
    expect((await userRow('choose.c@test'))!.must_change_password).toBe(0);

    // The second user: a reset by the emailed link makes the password their own.
    expect((await userRow('choose.b@test'))!.must_change_password).toBe(1);
    await callAppWithMailEnv('/api/auth/forgot', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ login: 'choose.b@test' }),
    });
    const resetEmail = sentEmails[sentEmails.length - 1]!;
    expect(resetEmail.to).toEqual(['choose.b@test']);
    const reset = await callAppWithMailEnv('/api/auth/reset', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ token: extractTokenFromEmail(resetEmail.text), new_password: 'link-own-9012' }),
    });
    expect(reset.status).toBe(200);
    expect((await userRow('choose.b@test'))!.must_change_password).toBe(0);
    const linkSignIn = await passwordSignIn('choose.b@test', 'link-own-9012');
    expect(linkSignIn.status).toBe(200);
    expect((await getMe(sessionOf(linkSignIn))).body.must_change_password).toBe(false);
  });

  it('T-AUTH-31 never shows a starting password or a hash in an answer, an audit row or a log line, and the list tells password_state and locked', async () => {
    const logSpies = (['log', 'info', 'warn', 'error'] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation(() => {}),
    );
    const passwords = ['start-1234', 'start-5678', 'my-own-5678', 'office-3456', 'office-7890'];
    const owner = await signInAs('owner@test', 'web');
    const staffBefore = await userRow('staff.a@test');
    const auditStart = await maxAuditId();

    // Every answer of EP-ADM-04, 05, 06, EP-AUTH-04 and EP-AUTH-07 made below is kept and read.
    const answers: string[] = [];
    const record = async (res: Response) => {
      expect(res.status).toBe(200);
      const text = await res.text();
      answers.push(text);
      return { res, text };
    };

    // The calls of T-AUTH-27.
    await record(await addUser(owner, 'seen.start@test', 'Seen Start', 'start-1234'));
    await record(await addUser(owner, 'seen.none@test', 'Seen None'));
    const startSignIn = await record(await passwordSignIn('seen.start@test', 'start-1234'));
    await record(await call(sessionOf(startSignIn.res), 'GET', '/api/me'));

    // A user with a password of their own.
    await record(await addUser(owner, 'seen.own@test', 'Seen Own', 'start-5678'));
    const ownSignIn = await record(await passwordSignIn('seen.own@test', 'start-5678'));
    await record(await call(sessionOf(ownSignIn.res), 'PUT', '/api/me/password', { new_password: 'my-own-5678' }));

    // One user who is locked.
    await lockByWrongPasswords('instructor.a@test');

    // The calls of T-AUTH-28.
    await record(await call(owner, 'PATCH', '/api/admin/users/2', { new_password: 'office-3456' }));
    await record(
      await call(owner, 'PATCH', '/api/admin/users/2', { new_password: 'office-7890', name: 'Priya K' }),
    );

    // The list: none, starting, set, and the locked one.
    const list = await record(await call(owner, 'GET', '/api/admin/users'));
    const byEmail = new Map(
      (JSON.parse(list.text) as { items: { email: string; password_state: string; locked: boolean }[] }).items.map(
        (u) => [u.email, u] as const,
      ),
    );
    expect(byEmail.get('seen.none@test')).toMatchObject({ password_state: 'none', locked: false });
    expect(byEmail.get('seen.start@test')).toMatchObject({ password_state: 'starting', locked: false });
    expect(byEmail.get('seen.own@test')).toMatchObject({ password_state: 'set', locked: false });
    expect(byEmail.get('staff.a@test')).toMatchObject({ password_state: 'starting', locked: false });
    expect(byEmail.get('instructor.a@test')).toMatchObject({ password_state: 'set', locked: true });

    // Nothing that left the server, was audited or was logged holds a password or a hash.
    await record(await call(owner, 'GET', '/api/admin/audit'));
    const auditRows = JSON.stringify((await env.DB_CENTRAL.prepare('SELECT * FROM admin_audit_log').all()).results);
    const logLines = logSpies.flatMap((spy) => spy.mock.calls.flat().map(String)).join('\n');
    const storedKeys = (
      await env.DB_CENTRAL.prepare('SELECT password_hash FROM users WHERE password_hash IS NOT NULL').all<{
        password_hash: string;
      }>()
    ).results.map((r) => r.password_hash.split('$')[3]!);
    expect(storedKeys.length).toBeGreaterThanOrEqual(3);
    for (const blob of [...answers, auditRows, logLines]) {
      for (const secret of [...passwords, ...storedKeys, 'pbkdf2$', 'password_hash']) {
        expect(blob).not.toContain(secret);
      }
    }

    // The user.password_set row: who and for whom, and no before or after.
    const passwordSetRows = await auditSince(auditStart, 'user.password_set');
    expect(passwordSetRows).toHaveLength(2);
    expect(passwordSetRows[0]).toEqual({
      action: 'user.password_set',
      actor_id: 1,
      entity_id: 2,
      summary: `Set a starting password for ${staffBefore!.name} (staff.a@test)`,
      before_json: null,
      after_json: null,
    });
    expect(passwordSetRows[1]).toMatchObject({ before_json: null, after_json: null });

    // `locked` is true only while locked_until is in the future.
    setTestClock(new Date(Date.parse(DEFAULT_TEST_CLOCK) + LOCK_MS + 1000).toISOString());
    const later = (await (await call(owner, 'GET', '/api/admin/users')).json()) as {
      items: { email: string; locked: boolean }[];
    };
    expect(later.items.find((u) => u.email === 'instructor.a@test')?.locked).toBe(false);
  });
});
