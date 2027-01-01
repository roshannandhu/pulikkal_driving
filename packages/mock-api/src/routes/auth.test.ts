import { beforeEach, describe, expect, it } from 'vitest';
import { controls } from '../controls';
import { handle } from '../handle';
import { SAMPLE_PASSWORD } from '../seed';
import { getStore, setRememberedUserEmail, setStoreClock } from '../store';

// D-115: sign-in with a password, the reset link, and the person's own password and user ID.
// The mock sends no email and does not count "3 emails an hour": the real API proves those.

let nowMs = Date.parse('2026-12-28T04:30:00Z');
const as = (email: string) => ({ Authorization: `Bearer mock.${email}` });

async function call(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
) {
  return handle({ method, path, query: {}, headers, body });
}
const code = (res: { body?: unknown }) => (res.body as { error: { code: string } }).error.code;
const signIn = (login: string, password: string, login_slug = 'pulikkal', client = 'web') =>
  call('POST', '/api/auth/password', { login, password, login_slug, client });
const user = (email: string) => getStore().central.users.find((u) => u.email === email)!;

beforeEach(() => {
  nowMs = Date.parse('2026-12-28T04:30:00Z');
  setStoreClock(() => new Date(nowMs));
  setRememberedUserEmail(null);
  controls.set({ data: 'seed', speed: 'instant', offline: false, failNext: null });
  controls.reset();
});

describe('EP-AUTH-07 password sign-in (D-115)', () => {
  it('signs in by Gmail and by user ID, on every login page (D-145)', async () => {
    const byEmail = await signIn('Staff.A@test', SAMPLE_PASSWORD);
    expect(byEmail.status).toBe(200);
    expect(byEmail.body).toMatchObject({ home: '/b/pulikkal', user: { email: 'staff.a@test' } });

    const byId = await signIn('staff.a', SAMPLE_PASSWORD, 'app', 'android');
    expect(byId.body).toMatchObject({ token: 'mock.staff.a@test' });

    // No page refuses a person: a branch user lands in their own branch from any page.
    expect((await signIn('staff.a', SAMPLE_PASSWORD, 'branch2')).body).toMatchObject({ home: '/b/pulikkal' });
    expect((await signIn('staff.a', SAMPLE_PASSWORD, 'admin')).body).toMatchObject({ home: '/b/pulikkal' });
    // A Super Admin lands in the branch of the page, and in /admin from the owner's page.
    expect((await signIn('owner', SAMPLE_PASSWORD, 'branch2')).body).toMatchObject({ home: '/b/branch2' });
    expect((await signIn('owner', SAMPLE_PASSWORD, 'admin')).body).toMatchObject({ home: '/admin' });
    expect(code(await signIn('inactive@test', SAMPLE_PASSWORD))).toBe('USER_INACTIVE');
  });

  it('gives one answer for an unknown login, a wrong password and an account with no password', async () => {
    expect(code(await signIn('nobody@test', SAMPLE_PASSWORD))).toBe('BAD_CREDENTIALS');
    expect(code(await signIn('staff.a', 'wrong-password'))).toBe('BAD_CREDENTIALS');
    user('staff.a@test').password = null;
    expect(code(await signIn('staff.a', SAMPLE_PASSWORD))).toBe('BAD_CREDENTIALS');
  });

  it('locks password sign-in for 15 minutes after 5 wrong passwords', async () => {
    for (let i = 0; i < 5; i++) expect(code(await signIn('staff.a', 'wrong-password'))).toBe('BAD_CREDENTIALS');
    expect(code(await signIn('staff.a', SAMPLE_PASSWORD))).toBe('ACCOUNT_LOCKED');

    // Google sign-in still works (the mock takes the email as the credential).
    const google = await call('POST', '/api/auth/google', {
      credential: 'staff.a@test',
      login_slug: 'pulikkal',
      client: 'web',
    });
    expect(google.status).toBe(200);

    nowMs += 15 * 60 * 1000 + 1;
    expect((await signIn('staff.a', SAMPLE_PASSWORD)).status).toBe(200);
  });
});

describe('EP-AUTH-08 and EP-AUTH-09 forgot and reset (D-115)', () => {
  it('answers the same for a known and an unknown login, and the link works once', async () => {
    const unknown = await call('POST', '/api/auth/forgot', { login: 'nobody@test' });
    const known = await call('POST', '/api/auth/forgot', { login: 'staff.a' });
    expect(unknown.body).toEqual({ ok: true });
    expect(known.body).toEqual(unknown.body);

    const token = user('staff.a@test').reset_token!;
    expect(code(await call('POST', '/api/auth/reset', { token, new_password: 'short' }))).toBe('VALIDATION');
    const reset = await call('POST', '/api/auth/reset', { token, new_password: 'new-password-1' });
    expect(reset.body).toEqual({ ok: true });
    expect((await signIn('staff.a', 'new-password-1')).status).toBe(200);
    expect(code(await signIn('staff.a', SAMPLE_PASSWORD))).toBe('BAD_CREDENTIALS');

    // Single use.
    expect(code(await call('POST', '/api/auth/reset', { token, new_password: 'new-password-2' }))).toBe(
      'RESET_LINK_INVALID',
    );
  });

  it('refuses a link after 30 minutes, and a made-up token', async () => {
    await call('POST', '/api/auth/forgot', { login: 'staff.a@test' });
    const token = user('staff.a@test').reset_token!;
    nowMs += 30 * 60 * 1000 + 1;
    expect(code(await call('POST', '/api/auth/reset', { token, new_password: 'new-password-1' }))).toBe(
      'RESET_LINK_INVALID',
    );
    expect(
      code(await call('POST', '/api/auth/reset', { token: 'x'.repeat(30), new_password: 'new-password-1' })),
    ).toBe('RESET_LINK_INVALID');
  });
});

describe('EP-AUTH-10 and EP-AUTH-11 the person\'s own password and user ID (D-115)', () => {
  it('shows the user ID and whether a password is set in /api/me', async () => {
    const me = await call('GET', '/api/me', undefined, as('vehicle.a@test'));
    expect(me.body).toMatchObject({ username: 'vehicle.a', has_password: true });
  });

  it('asks for the current password only when one is set', async () => {
    const RAVI = as('vehicle.a@test');
    expect(code(await call('PUT', '/api/me/password', { new_password: 'new-password-1' }, RAVI))).toBe(
      'WRONG_PASSWORD',
    );
    expect(
      code(
        await call('PUT', '/api/me/password', { current_password: 'nope', new_password: 'new-password-1' }, RAVI),
      ),
    ).toBe('WRONG_PASSWORD');
    const changed = await call(
      'PUT',
      '/api/me/password',
      { current_password: SAMPLE_PASSWORD, new_password: 'new-password-1' },
      RAVI,
    );
    expect(changed.body).toEqual({ ok: true });

    // No password yet (a person who has only used Google): none is asked.
    user('staff.a@test').password = null;
    const first = await call('PUT', '/api/me/password', { new_password: 'first-password' }, as('staff.a@test'));
    expect(first.body).toEqual({ ok: true });
    expect((await signIn('staff.a', 'first-password')).status).toBe(200);

    // Signed out (the web sign-in above left a mock session).
    setRememberedUserEmail(null);
    expect((await call('PUT', '/api/me/password', { new_password: 'new-password-1' })).status).toBe(401);
  });

  it('accepts and removes a push token for every signed-in role, and nobody else (D-119)', async () => {
    const token = 'ExponentPushToken[mock-phone-1]';
    for (const email of ['owner@test', 'staff.a@test', 'instructor.a@test', 'vehicle.a@test']) {
      const put = await call('PUT', '/api/me/push-token', { token, device_label: 'Pixel' }, as(email));
      expect(put.body).toEqual({ ok: true });
    }
    const removed = await call('DELETE', '/api/me/push-token', { token }, as('staff.a@test'));
    expect(removed.body).toEqual({ ok: true });
    expect(code(await call('PUT', '/api/me/push-token', { token: 'short' }, as('staff.a@test')))).toBe(
      'VALIDATION',
    );
    expect((await call('PUT', '/api/me/push-token', { token })).status).toBe(401);
  });

  it('sets, refuses and removes a user ID', async () => {
    const STAFF = as('staff.a@test');
    const set = await call('PUT', '/api/me/username', { username: 'Saritha_1' }, STAFF);
    expect(set.body).toEqual({ username: 'saritha_1' });
    expect((await signIn('saritha_1', SAMPLE_PASSWORD)).status).toBe(200);

    expect(code(await call('PUT', '/api/me/username', { username: 'owner' }, STAFF))).toBe('USERNAME_TAKEN');
    expect(code(await call('PUT', '/api/me/username', { username: 'a@b.c' }, STAFF))).toBe('VALIDATION');
    expect(code(await call('PUT', '/api/me/username', { username: 'abc' }, STAFF))).toBe('VALIDATION');

    const removed = await call('PUT', '/api/me/username', { username: null }, STAFF);
    expect(removed.body).toEqual({ username: null });
    expect(code(await signIn('saritha_1', SAMPLE_PASSWORD))).toBe('BAD_CREDENTIALS');
  });
});
