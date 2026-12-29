import { env, SELF } from 'cloudflare:test';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

describe('Auth, sessions, headers, idempotency, and validation (P1-T04, P1-T08)', () => {
  beforeAll(async () => {
    await seedTestDatabases(env);
  });

  afterEach(() => {
    resetTestClock();
  });

  it('T-AUTH-05 expires web sessions after 7 days, Android after 30 days, and throttles sliding last_seen_at to once per hour', async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    const webSess = await signInAs('staff.a@test', 'web');
    const androidSess = await signInAs('staff.a@test', 'android');

    const firstRow = await env.DB_CENTRAL.prepare(
      "SELECT id, last_seen_at, expires_at FROM sessions WHERE client = 'web' ORDER BY id DESC LIMIT 1",
    ).first<{ id: number; last_seen_at: string; expires_at: string }>();
    expect(firstRow?.last_seen_at).toBe('2026-12-20T04:30:00.000Z');

    // 30 minutes later: within 1 hour, last_seen_at should NOT update
    setTestClock('2026-12-20T05:00:00Z');
    const r1 = await SELF.fetch('http://example.com/api/me', { headers: authHeaders(webSess) });
    expect(r1.status).toBe(200);
    const after30m = await env.DB_CENTRAL.prepare('SELECT last_seen_at FROM sessions WHERE id = ?')
      .bind(firstRow!.id)
      .first<{ last_seen_at: string }>();
    expect(after30m?.last_seen_at).toBe('2026-12-20T04:30:00.000Z');

    // 61 minutes later: last_seen_at updates once
    setTestClock('2026-12-20T05:31:00Z');
    const r2 = await SELF.fetch('http://example.com/api/me', { headers: authHeaders(webSess) });
    expect(r2.status).toBe(200);
    const after61m = await env.DB_CENTRAL.prepare('SELECT last_seen_at FROM sessions WHERE id = ?')
      .bind(firstRow!.id)
      .first<{ last_seen_at: string }>();
    expect(after61m?.last_seen_at).toBe('2026-12-20T05:31:00.000Z');

    // 7 days + 1 minute after 05:31 -> web expired, Android still active
    setTestClock('2026-12-27T05:32:00Z');
    const webExpired = await SELF.fetch('http://example.com/api/me', { headers: authHeaders(webSess) });
    expect(webExpired.status).toBe(401);
    const androidAlive = await SELF.fetch('http://example.com/api/me', { headers: authHeaders(androidSess) });
    expect(androidAlive.status).toBe(200);

    // 30 days + 1 minute after 05:32 -> Android expired
    setTestClock('2027-01-26T05:33:00Z');
    const androidExpired = await SELF.fetch('http://example.com/api/me', { headers: authHeaders(androidSess) });
    expect(androidExpired.status).toBe(401);
  });

  it('T-AUTH-07 enforces CSRF Origin and X-Requested-With on cookie non-GET requests only', async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    const webSess = await signInAs('owner@test', 'web');
    const androidSess = await signInAs('owner@test', 'android');

    const body = JSON.stringify({ name: 'Updated Owner' });

    // Cookie POST without X-Requested-With -> 403 CSRF
    const missingHeader = await SELF.fetch('http://example.com/api/admin/users/1', {
      method: 'PATCH',
      headers: {
        Cookie: webSess.cookie!,
        Origin: 'http://localhost:5173',
        'Content-Type': 'application/json',
      },
      body,
    });
    expect(missingHeader.status).toBe(403);
    expect(((await missingHeader.json()) as { error: { code: string } }).error.code).toBe('CSRF');

    // Cookie POST with foreign Origin -> 403 CSRF
    const badOrigin = await SELF.fetch('http://example.com/api/admin/users/1', {
      method: 'PATCH',
      headers: {
        Cookie: webSess.cookie!,
        Origin: 'https://evil.example',
        'X-Requested-With': 'pulikkal',
        'Content-Type': 'application/json',
      },
      body,
    });
    expect(badOrigin.status).toBe(403);
    expect(((await badOrigin.json()) as { error: { code: string } }).error.code).toBe('CSRF');

    // Bearer token without Origin or X-Requested-With -> accepted
    const bearerOk = await SELF.fetch('http://example.com/api/admin/users/1', {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${androidSess.token!}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: 'Owner' }),
    });
    expect(bearerOk.status).toBe(200);

    // Cookie GET without those headers -> accepted
    const getOk = await SELF.fetch('http://example.com/api/me', {
      headers: { Cookie: webSess.cookie! },
    });
    expect(getOk.status).toBe(200);
  });

  it('T-AUTH-10 revokes session and clears cookie on EP-AUTH-03 logout', async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    const sess = await signInAs('staff.a@test', 'web');

    const logoutRes = await SELF.fetch('http://example.com/api/auth/logout', {
      method: 'POST',
      headers: authHeaders(sess),
    });
    expect(logoutRes.status).toBe(204);
    expect(logoutRes.headers.get('Set-Cookie')).toContain('Max-Age=0');

    const afterRes = await SELF.fetch('http://example.com/api/me', {
      headers: authHeaders(sess),
    });
    expect(afterRes.status).toBe(401);
  });

  it('T-AUTH-12 covers EP-AUTH-04 (/api/me), EP-AUTH-05 (public branch), and EP-AUTH-06 (/api/health)', async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    const owner = await signInAs('owner@test', 'web');
    const staff = await signInAs('staff.a@test', 'web');
    const instructor = await signInAs('instructor.a@test', 'web');

    const ownerMe = (await (
      await SELF.fetch('http://example.com/api/me', { headers: authHeaders(owner) })
    ).json()) as { branches: Array<{ slug: string }>; instructor: unknown };
    expect(ownerMe.branches.map((b) => b.slug)).toEqual(['pulikkal', 'branch2']);
    expect(ownerMe.instructor).toBeNull();

    const staffMe = (await (
      await SELF.fetch('http://example.com/api/me', { headers: authHeaders(staff) })
    ).json()) as { branches: Array<{ slug: string }>; instructor: unknown };
    expect(staffMe.branches.map((b) => b.slug)).toEqual(['pulikkal']);
    expect(staffMe.instructor).toBeNull();

    const instMe = (await (
      await SELF.fetch('http://example.com/api/me', { headers: authHeaders(instructor) })
    ).json()) as {
      branches: Array<{ slug: string }>;
      instructor: { collect_fees: boolean; add_extra_classes: boolean; add_students: string[] };
    };
    expect(instMe.branches.map((b) => b.slug)).toEqual(['pulikkal']);
    expect(instMe.instructor).toEqual({
      collect_fees: true,
      add_extra_classes: true,
      add_students: ['learning_licence', 'learning', 'licence_only'],
    });

    const pubOk = await SELF.fetch('http://example.com/api/public/branches/pulikkal');
    expect(pubOk.status).toBe(200);
    expect(await pubOk.json()).toEqual({ slug: 'pulikkal', name: 'Pulikkal Motor Driving School' });

    const pubMissing = await SELF.fetch('http://example.com/api/public/branches/nope');
    expect(pubMissing.status).toBe(404);

    const health = await SELF.fetch('http://example.com/api/health');
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ ok: true, time: '2026-12-20T04:30:00.000Z' });
  });

  it('T-AUTH-14 returns 404 NOT_FOUND for /api/test/session when ENV is staging or production', async () => {
    const mod = await import('../../src/index');
    for (const nonLocalEnv of ['staging', 'production']) {
      const res = await mod.app.request(
        'http://example.com/api/test/session',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'owner@test' }),
        },
        { ...env, ENV: nonLocalEnv },
      );
      expect(res.status).toBe(404);
      const body = (await res.json()) as { error: { code: string } };
      expect(body.error.code).toBe('NOT_FOUND');
    }
  });

  it('T-SEC-02 sets all required security headers and Cache-Control: no-store on API responses including 403 CSRF and 404', async () => {
    const assertSecHeaders = (res: Response) => {
      expect(res.headers.get('Strict-Transport-Security')).toBe('max-age=31536000; includeSubDomains');
      expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
      expect(res.headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
      expect(res.headers.get('X-Frame-Options')).toBe('DENY');
      expect(res.headers.get('Permissions-Policy')).toBe('camera=(self), microphone=(), geolocation=()');
      expect(res.headers.get('Content-Security-Policy')).toContain("default-src 'self'");
      expect(res.headers.get('Cache-Control')).toBe('no-store');
    };

    const okRes = await SELF.fetch('http://example.com/api/health');
    assertSecHeaders(okRes);

    const notFoundRes = await SELF.fetch('http://example.com/api/nope');
    expect(notFoundRes.status).toBe(404);
    assertSecHeaders(notFoundRes);

    const webSess = await signInAs('owner@test', 'web');
    const csrfRes = await SELF.fetch('http://example.com/api/admin/users/1', {
      method: 'PATCH',
      headers: {
        Cookie: webSess.cookie!,
        Origin: 'http://localhost:5173',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: 'Nope' }),
    });
    expect(csrfRes.status).toBe(403);
    assertSecHeaders(csrfRes);
  });

  it('T-OPS-07 maps a simulated database limit error to 503 SERVICE_LIMIT', async () => {
    const res = await SELF.fetch('http://example.com/api/test/service-limit');
    expect(res.status).toBe(503);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe('SERVICE_LIMIT');
  });

  it('T-VAL-01 rejects extra unknown fields with 400 VALIDATION and fields', async () => {
    const owner = await signInAs('owner@test', 'web');
    const res = await SELF.fetch('http://example.com/api/admin/branches', {
      method: 'POST',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        slug: 'extra-test',
        name: 'Extra Test',
        code_prefix: 'EX1',
        db_binding: 'DB_BRANCH_PULIKKAL',
        r2_binding: 'FILES_PULIKKAL',
        unexpected_field: 'bad',
      }),
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: { code: string; fields?: Record<string, string> } };
    expect(body.error.code).toBe('VALIDATION');
    expect(body.error.fields).toHaveProperty('unexpected_field');
  });

  it('P1-T08 idempotency replays same key, rejects missing header, rejects conflicting body, and handles concurrent calls', async () => {
    const staff = await signInAs('staff.a@test', 'web');

    // Missing header -> 400 VALIDATION
    const missing = await SELF.fetch('http://example.com/api/test/idempotency', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ value: 'a' }),
    });
    expect(missing.status).toBe(400);
    expect(((await missing.json()) as { error: { code: string } }).error.code).toBe('VALIDATION');

    // First call succeeds
    const key = 'idem-test-key-1';
    const first = await SELF.fetch('http://example.com/api/test/idempotency', {
      method: 'POST',
      headers: authHeaders(staff, {
        'Content-Type': 'application/json',
        'Idempotency-Key': key,
      }),
      body: JSON.stringify({ value: 'hello' }),
    });
    expect(first.status).toBe(200);
    expect(first.headers.get('Idempotent-Replay')).toBeNull();
    const firstJson = await first.json();

    // Repeat returns identical body with Idempotent-Replay: true
    const replay = await SELF.fetch('http://example.com/api/test/idempotency', {
      method: 'POST',
      headers: authHeaders(staff, {
        'Content-Type': 'application/json',
        'Idempotency-Key': key,
      }),
      body: JSON.stringify({ value: 'hello' }),
    });
    expect(replay.status).toBe(200);
    expect(replay.headers.get('Idempotent-Replay')).toBe('true');
    expect(await replay.json()).toEqual(firstJson);

    // Different body under same key -> 409 IDEMPOTENCY_CONFLICT
    const conflict = await SELF.fetch('http://example.com/api/test/idempotency', {
      method: 'POST',
      headers: authHeaders(staff, {
        'Content-Type': 'application/json',
        'Idempotency-Key': key,
      }),
      body: JSON.stringify({ value: 'different' }),
    });
    expect(conflict.status).toBe(409);
    expect(((await conflict.json()) as { error: { code: string } }).error.code).toBe(
      'IDEMPOTENCY_CONFLICT',
    );

    // Two concurrent requests with same key produce one counter increment
    const beforeCounter = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT value FROM counters WHERE name = 'student'",
    ).first<{ value: number }>();

    const concKey = 'idem-concurrent-1';
    const [c1, c2] = await Promise.all([
      SELF.fetch('http://example.com/api/test/idempotency', {
        method: 'POST',
        headers: authHeaders(staff, {
          'Content-Type': 'application/json',
          'Idempotency-Key': concKey,
        }),
        body: JSON.stringify({ value: 'race' }),
      }),
      SELF.fetch('http://example.com/api/test/idempotency', {
        method: 'POST',
        headers: authHeaders(staff, {
          'Content-Type': 'application/json',
          'Idempotency-Key': concKey,
        }),
        body: JSON.stringify({ value: 'race' }),
      }),
    ]);

    expect([c1.status, c2.status].sort()).toEqual([200, 200]);
    const afterCounter = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT value FROM counters WHERE name = 'student'",
    ).first<{ value: number }>();
    expect(afterCounter!.value - beforeCounter!.value).toBe(1);
  });

  it('P1-T08 two requests with the same key that overlap on purpose: one writes, the other gets the replay (200, not 500)', async () => {
    const staff = await signInAs('staff.a@test', 'web');
    const before = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT value FROM counters WHERE name = 'student'",
    ).first<{ value: number }>();

    // Both requests pass the "key is new" check, then both reach the write: one hits UNIQUE on the key.
    // The delay header makes that overlap certain instead of depending on timing.
    const call = () =>
      SELF.fetch('http://example.com/api/test/idempotency', {
        method: 'POST',
        headers: authHeaders(staff, {
          'Content-Type': 'application/json',
          'Idempotency-Key': 'idem-overlap-1',
          'X-Test-Delay-Ms': '200',
        }),
        body: JSON.stringify({ value: 'overlap' }),
      });
    const [a, b] = await Promise.all([call(), call()]);

    expect([a.status, b.status]).toEqual([200, 200]);
    const replays = [a, b].filter((r) => r.headers.get('Idempotent-Replay') === 'true');
    expect(replays).toHaveLength(1);
    expect(await a.json()).toEqual(await b.json());
    const after = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT value FROM counters WHERE name = 'student'",
    ).first<{ value: number }>();
    expect(after!.value - before!.value).toBe(1);
  });

  it('treats malformed percent-encoded session cookies as unauthenticated (401)', async () => {
    const res = await SELF.fetch('http://example.com/api/me', {
      headers: { Cookie: 'sid=%E0%A4%A' },
    });
    expect(res.status).toBe(401);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('UNAUTHENTICATED');
  });
});
