import { env } from 'cloudflare:test';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../../src/index';
import type { Env } from '../../src/env';
import { runCentralDailyCleanup } from '../../src/db/reconcile';
import { resetMailTokenCacheForTests } from '../../src/lib/mail';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { SAMPLE_PASSWORD, seedTestDatabases } from '../seed';
import { answerFakeGmail, FAKE_GMAIL_ENV, newFakeGmail, type SentEmail } from './fake-gmail';

function at(offsetSeconds: number): string {
  return new Date(Date.parse(DEFAULT_TEST_CLOCK) + offsetSeconds * 1000).toISOString();
}

async function call(path: string, body: unknown): Promise<Response> {
  const testEnv: Env = {
    ...(env as unknown as Env),
    ...FAKE_GMAIL_ENV,
    AUTH_RATE_LIMIT: undefined,
  };
  return app.fetch(
    new Request(`http://example.com${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
    testEnv,
  );
}

const ask = (email: string) => call('/api/auth/code', { email });
const verify = (email: string, code: string, extra: Record<string, unknown> = {}) =>
  call('/api/auth/code/verify', { email, code, login_slug: 'pulikkal', client: 'web', ...extra });

async function countRows(sqlText: string): Promise<number> {
  const row = await env.DB_CENTRAL.prepare(sqlText).first<{ n: number }>();
  return Number(row?.n ?? 0);
}

describe('Sign in with an emailed code (D-131, T-AUTH-32 to T-AUTH-37)', () => {
  let sent: SentEmail[];

  const lastCode = (): string => {
    const match = /^(\d{6})$/m.exec(sent[sent.length - 1]?.text ?? '');
    if (!match) throw new Error('No code in the last email');
    return match[1]!;
  };

  beforeAll(async () => {
    await seedTestDatabases(env);
  });

  beforeEach(() => {
    setTestClock(DEFAULT_TEST_CLOCK);
    resetMailTokenCacheForTests();
    const gmail = newFakeGmail();
    sent = gmail.sent;
    const originalFetch = globalThis.fetch.bind(globalThis);
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url =
        typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);
      return answerFakeGmail(gmail, url, init) ?? originalFetch(input, init);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetTestClock();
  });

  it('T-AUTH-32 sends a code only to a listed, active address, and answers everyone the same', async () => {
    const listed = await ask('staff.a@test');
    const off = await ask('inactive@test');
    const unknown = await ask('nobody@test');
    const spaced = await ask('  STAFF.A@test ');

    for (const res of [listed, off, unknown, spaced]) {
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true });
    }
    // The fourth call came inside the 30 seconds, so it sent nothing.
    expect(sent).toHaveLength(1);
    expect(sent[0]!.to).toEqual(['staff.a@test']);
    expect(sent[0]!.subject).toBe('Your sign-in code - Pulikkal Motor Driving School');
    expect(sent[0]!.text).toContain('It works once and for 10 minutes.');

    const rows = await env.DB_CENTRAL.prepare(
      'SELECT user_id, salt, code_hash, expires_at, tries, used_at FROM login_codes',
    ).all<{
      user_id: number;
      salt: string;
      code_hash: string;
      expires_at: string;
      tries: number;
      used_at: string | null;
    }>();
    expect(rows.results).toHaveLength(1);
    const row = rows.results[0]!;
    expect(row.user_id).toBe(2);
    expect(row.code_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.code_hash).not.toContain(lastCode());
    expect(row.salt.length).toBeGreaterThanOrEqual(16);
    expect(row.expires_at).toBe(at(600));
    expect(row.tries).toBe(0);
    expect(row.used_at).toBeNull();
    expect(
      await countRows(
        `SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = 'auth.code_requested'`,
      ),
    ).toBe(1);

    // The six digits are in the email and nowhere else the server writes.
    const audit = await env.DB_CENTRAL.prepare(
      'SELECT summary, after_json FROM admin_audit_log',
    ).all<{
      summary: string;
      after_json: string | null;
    }>();
    expect(JSON.stringify(audit.results)).not.toContain(lastCode());
  });

  it('T-AUTH-33 signs in with the right code once, on the web, Android and desktop', async () => {
    await ask('staff.a@test');
    const web = await verify('staff.a@test', lastCode());
    expect(web.status).toBe(200);
    expect(web.headers.get('Set-Cookie')).toContain('sid=');
    const body = (await web.json()) as {
      user: { email: string; last_login_at: string };
      home: string;
    };
    expect(body.user.email).toBe('staff.a@test');
    expect(body.user.last_login_at).toBe(DEFAULT_TEST_CLOCK.replace('Z', '.000Z'));
    expect(body.home).toBe('/b/pulikkal');
    expect(
      await countRows(`SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = 'auth.code_login'`),
    ).toBe(1);
    expect(await countRows('SELECT COUNT(*) AS n FROM login_codes WHERE used_at IS NOT NULL')).toBe(
      1,
    );

    const again = await verify('staff.a@test', lastCode());
    expect(again.status).toBe(401);
    expect(((await again.json()) as { error: { code: string } }).error.code).toBe('CODE_INVALID');

    setTestClock(at(60));
    await ask('staff.a@test');
    const android = await verify('staff.a@test', lastCode(), {
      login_slug: 'app',
      client: 'android',
    });
    expect(android.status).toBe(200);
    const androidBody = (await android.json()) as { token: string; home: string };
    expect(androidBody.token.length).toBeGreaterThan(20);
    expect(androidBody.home).toBe('/b/pulikkal');

    setTestClock(at(120));
    await ask('staff.a@test');
    const desktop = await verify('staff.a@test', lastCode(), {
      client: 'desktop',
      state: 's'.repeat(43),
    });
    expect(desktop.status).toBe(200);
    expect(desktop.headers.get('Set-Cookie')).toBeNull();
    expect(
      ((await desktop.json()) as { handoff_code: string }).handoff_code.length,
    ).toBeGreaterThan(20);

    // The password and its counters are as they were.
    const user = await env.DB_CENTRAL.prepare(
      'SELECT failed_logins, locked_until, must_change_password, password_hash FROM users WHERE id = 2',
    ).first<{
      failed_logins: number;
      locked_until: string | null;
      must_change_password: number;
      password_hash: string;
    }>();
    expect(user).toMatchObject({ failed_logins: 0, locked_until: null, must_change_password: 0 });
    expect(user!.password_hash).toMatch(/^pbkdf2\$/);
  });

  it('T-AUTH-34 waits 30 seconds between codes, allows 5 an hour, and keeps one live code', async () => {
    await ask('staff.a@test');
    const first = lastCode();
    await ask('staff.a@test');
    expect(sent).toHaveLength(1);

    setTestClock(at(31));
    await ask('staff.a@test');
    expect(sent).toHaveLength(2);
    const second = lastCode();
    expect((await verify('staff.a@test', first === second ? '000000' : first)).status).toBe(401);
    expect((await verify('staff.a@test', second)).status).toBe(200);

    // Five codes in the hour (the two above and three more), the sixth sends nothing.
    for (let i = 0; i < 3; i += 1) {
      setTestClock(at(70 + i * 31));
      await ask('staff.a@test');
    }
    expect(sent).toHaveLength(5);
    setTestClock(at(70 + 3 * 31));
    const sixth = await ask('staff.a@test');
    expect(sixth.status).toBe(200);
    expect(await sixth.json()).toEqual({ ok: true });
    expect(sent).toHaveLength(5);

    // An hour after the first, codes can be asked for again.
    setTestClock(at(3600 + 40));
    await ask('staff.a@test');
    expect(sent).toHaveLength(6);
  });

  it('T-AUTH-37b lets only one of two simultaneous requests with the same right code sign in', async () => {
    await ask('staff.a@test');
    const real = lastCode();
    const answers = await Promise.all([verify('staff.a@test', real), verify('staff.a@test', real)]);
    expect(answers.map((r) => r.status).sort()).toEqual([200, 401]);
    const rows = await countRows('SELECT COUNT(*) AS n FROM sessions');
    expect(rows).toBeGreaterThan(0);
  });

  it('T-AUTH-35 kills a code after five wrong tries, and refuses expired, unknown and malformed ones', async () => {
    await ask('staff.a@test');
    const real = lastCode();
    const wrong = real === '111111' ? '222222' : '111111';
    for (let i = 0; i < 5; i += 1) {
      const res = await verify('staff.a@test', wrong);
      expect(res.status).toBe(401);
      expect(((await res.json()) as { error: { code: string } }).error.code).toBe('CODE_INVALID');
    }
    expect((await verify('staff.a@test', real)).status).toBe(401);

    // Expired: 10 min 1 s after it was made.
    setTestClock(at(100));
    await ask('staff.a@test');
    const late = lastCode();
    setTestClock(at(100 + 601));
    expect((await verify('staff.a@test', late)).status).toBe(401);

    // Unknown address; the same answer as a wrong code.
    const unknown = await verify('nobody@test', '123456');
    expect(unknown.status).toBe(401);
    expect(((await unknown.json()) as { error: { code: string } }).error.code).toBe('CODE_INVALID');

    expect((await verify('staff.a@test', '12345')).status).toBe(400);
    expect((await verify('staff.a@test', '1234567')).status).toBe(400);

    // A wrong code never locks the other ways of signing in.
    const user = await env.DB_CENTRAL.prepare(
      'SELECT failed_logins, locked_until FROM users WHERE id = 2',
    ).first<{
      failed_logins: number;
      locked_until: string | null;
    }>();
    expect(user).toMatchObject({ failed_logins: 0, locked_until: null });
    const password = await call('/api/auth/password', {
      login: 'staff.a@test',
      password: SAMPLE_PASSWORD,
      login_slug: 'pulikkal',
      client: 'web',
    });
    expect(password.status).toBe(200);
  });

  it('T-AUTH-36 signs in on every login page after a right code (D-145) and refuses a switched-off account', async () => {
    const codeFor = async (email: string, offset: number) => {
      setTestClock(at(offset));
      await ask(email);
      return lastCode();
    };

    const homeOf = async (res: Response) => ((await res.json()) as { home: string }).home;

    // The owner's page signs a branch user in and places them in their own branch; the code is used up.
    const onAdmin = await verify('staff.a@test', await codeFor('staff.a@test', 0), {
      login_slug: 'admin',
    });
    expect(onAdmin.status).toBe(200);
    expect(await homeOf(onAdmin)).toBe('/b/pulikkal');
    expect((await verify('staff.a@test', lastCode())).status).toBe(401);

    // The other branch's page does the same.
    const onOtherBranch = await verify('staff.a@test', await codeFor('staff.a@test', 40), {
      login_slug: 'branch2',
    });
    expect(onOtherBranch.status).toBe(200);
    expect(await homeOf(onOtherBranch)).toBe('/b/pulikkal');

    expect(
      (
        await verify('staff.a@test', await codeFor('staff.a@test', 80), {
          login_slug: 'app',
          client: 'android',
        })
      ).status,
    ).toBe(200);

    const owner = await verify('owner@test', await codeFor('owner@test', 120), {
      login_slug: 'branch2',
    });
    expect(owner.status).toBe(200);
    expect(((await owner.json()) as { home: string }).home).toBe('/b/branch2');

    // A switched-off person is never sent a code; one made by hand is still refused with USER_INACTIVE.
    const salt = 'manualsalt';
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:654321`));
    const hex = Array.from(new Uint8Array(hash))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    await env.DB_CENTRAL.prepare(
      `INSERT INTO login_codes (user_id, salt, code_hash, created_at, expires_at, tries) VALUES (6, ?, ?, ?, ?, 0)`,
    )
      .bind(salt, hex, at(120), at(720))
      .run();
    const inactive = await verify('inactive@test', '654321');
    expect(inactive.status).toBe(403);
    expect(((await inactive.json()) as { error: { code: string } }).error.code).toBe(
      'USER_INACTIVE',
    );
    expect(
      await countRows(
        `SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = 'auth.login_refused' AND after_json LIKE '%USER_INACTIVE%'`,
      ),
    ).toBeGreaterThanOrEqual(1);
    // No page refused anyone.
    expect(
      await countRows(`SELECT COUNT(*) AS n FROM admin_audit_log WHERE after_json LIKE '%WRONG_%'`),
    ).toBe(0);
  });

  it('T-AUTH-37 deletes expired codes in the nightly cleanup and keeps live ones', async () => {
    await ask('staff.a@test');
    setTestClock(at(3600));
    await ask('staff.a@test');
    expect(await countRows('SELECT COUNT(*) AS n FROM login_codes')).toBe(2);

    const summary = await runCentralDailyCleanup(env as unknown as Env, new Date(at(3600 + 60)));
    expect(summary.deleted_login_codes).toBe(1);
    expect(await countRows('SELECT COUNT(*) AS n FROM login_codes')).toBe(1);
  });
});
