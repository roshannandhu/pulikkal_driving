import { beforeEach, describe, expect, it } from 'vitest';
import { controls } from '../controls';
import { handle } from '../handle';
import { getStore, setRememberedUserEmail, setStoreClock } from '../store';

// D-121: the Super Admin gives a user a starting password and can reset it; the person is asked
// to choose their own.
const OWNER = { Authorization: 'Bearer mock.owner@test' };
const as = (email: string) => ({ Authorization: `Bearer mock.${email}` });

async function call(
  method: 'GET' | 'POST' | 'PATCH' | 'PUT',
  path: string,
  body?: unknown,
  headers: Record<string, string> = OWNER,
) {
  const res = await handle({ method, path, query: {}, headers, body });
  const b = res.body as Record<string, unknown> & {
    error?: { code: string; fields?: Record<string, string> };
  };
  return { status: res.status, body: b, code: b?.error?.code, fields: b?.error?.fields };
}

const signIn = (login: string, password: string) =>
  call('POST', '/api/auth/password', { login, password, login_slug: 'pulikkal', client: 'web' }, {});

const newUser = (password?: string) =>
  call('POST', '/api/admin/users', {
    email: 'new.person@test',
    name: 'New Person',
    role: 'staff',
    // D-149: every branch login has a staff record; this one is made with the login.
    phone: '9847055512',
    branch_id: 1,
    ...(password ? { password } : {}),
  });

beforeEach(() => {
  setStoreClock(() => new Date('2026-12-20T04:30:00Z'));
  setRememberedUserEmail(null);
  controls.set({ data: 'seed', speed: 'instant', offline: false, failNext: null });
  controls.reset();
});

describe('a starting password set by the admin (D-121)', () => {
  it('lets the new user sign in, makes them choose their own, and then lets them in as usual', async () => {
    const created = await newUser('start-1234');
    expect(created.status).toBe(200);
    expect(created.body).toMatchObject({ password_state: 'starting', locked: false });
    // The password is never sent back.
    expect(JSON.stringify(created.body)).not.toContain('start-1234');

    expect((await signIn('new.person@test', 'start-1234')).status).toBe(200);
    const me = await call('GET', '/api/me', undefined, as('new.person@test'));
    expect(me.body).toMatchObject({ has_password: true, must_change_password: true });

    // Choosing their own needs no current password while the starting one is in place.
    expect((await call('PUT', '/api/me/password', { new_password: 'my-own-5678' }, as('new.person@test'))).status).toBe(200);
    expect((await call('GET', '/api/me', undefined, as('new.person@test'))).body).toMatchObject({
      must_change_password: false,
    });
    expect((await signIn('new.person@test', 'start-1234')).code).toBe('BAD_CREDENTIALS');
    expect((await signIn('new.person@test', 'my-own-5678')).status).toBe(200);
    // From now on the current password is asked for again.
    expect(
      (await call('PUT', '/api/me/password', { new_password: 'another-9012' }, as('new.person@test'))).code,
    ).toBe('WRONG_PASSWORD');

    const list = await call('GET', '/api/admin/users');
    const row = (list.body.items as { email: string; password_state: string }[]).find(
      (u) => u.email === 'new.person@test',
    );
    expect(row?.password_state).toBe('set');
  });

  it('adds a user with no password as before, and refuses a starting password that is too short', async () => {
    expect((await newUser('short')).code).toBe('VALIDATION');
    const created = await newUser();
    expect(created.body).toMatchObject({ password_state: 'none' });
    expect((await signIn('new.person@test', 'anything-at-all')).code).toBe('BAD_CREDENTIALS');
  });

  it('resets a password, clears the lock, and asks for a new one again', async () => {
    const created = await newUser('start-1234');
    const id = created.body.id as number;
    await call('PUT', '/api/me/password', { new_password: 'my-own-5678' }, as('new.person@test'));

    // Five wrong passwords lock the account.
    for (let i = 0; i < 5; i += 1) await signIn('new.person@test', 'wrong-password');
    expect((await signIn('new.person@test', 'my-own-5678')).code).toBe('ACCOUNT_LOCKED');
    const locked = (await call('GET', '/api/admin/users')).body.items as { id: number; locked: boolean }[];
    expect(locked.find((u) => u.id === id)?.locked).toBe(true);

    const reset = await call('PATCH', `/api/admin/users/${id}`, { new_password: 'office-3456' });
    expect(reset.status).toBe(200);
    expect(reset.body).toMatchObject({ password_state: 'starting', locked: false });
    expect((await signIn('new.person@test', 'office-3456')).status).toBe(200);
    expect((await call('GET', '/api/me', undefined, as('new.person@test'))).body).toMatchObject({
      must_change_password: true,
    });

    const audit = getStore().central.adminAudit.filter((a) => a.action === 'user.password_set');
    expect(audit).toHaveLength(1);
    expect(JSON.stringify(audit)).not.toContain('office-3456');
    // Only the password row: no empty "Updated user" row beside it.
    expect(
      getStore().central.adminAudit.filter((a) => a.action === 'user.update' && a.entity_id === id),
    ).toHaveLength(0);
  });

  it('is for the Super Admin only, and not for their own account', async () => {
    const created = await newUser();
    const id = created.body.id as number;
    expect(
      (await call('PATCH', `/api/admin/users/${id}`, { new_password: 'office-3456' }, as('staff.a@test'))).status,
    ).toBe(403);

    const owner = getStore().central.users.find((u) => u.email === 'owner@test')!;
    const own = await call('PATCH', `/api/admin/users/${owner.id}`, { new_password: 'office-3456' });
    expect(own.code).toBe('VALIDATION');
    expect(own.fields).toEqual({
      new_password: 'Use "Password" in your profile menu for your own account.',
    });
  });
});
