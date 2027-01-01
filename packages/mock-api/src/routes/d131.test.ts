import { beforeEach, describe, expect, it, vi } from 'vitest';
import { controls } from '../controls';
import { handle } from '../handle';
import { setRememberedUserEmail, setStoreClock } from '../store';

// D-131 (T-MOCK-10): sign in with a code emailed to the person; the mock's code is always 123456.
async function call(path: string, body: unknown) {
  const res = await handle({ method: 'POST', path, query: {}, headers: {}, body });
  const b = res.body as Record<string, unknown> & { error?: { code: string } };
  return { status: res.status, body: b, code: b?.error?.code };
}

const ask = (email: string) => call('/api/auth/code', { email });
const verify = (email: string, code: string, login_slug = 'pulikkal') =>
  call('/api/auth/code/verify', { email, code, login_slug, client: 'web' });

beforeEach(() => {
  setStoreClock(() => new Date('2026-12-20T04:30:00Z'));
  setRememberedUserEmail(null);
  controls.set({ data: 'seed', speed: 'instant', offline: false, failNext: null });
  controls.reset();
});

describe('EP-AUTH-12 and EP-AUTH-13 (D-131)', () => {
  it('answers { ok: true } for everyone and prints the code only for a listed, active user', async () => {
    const mail = vi.spyOn(console, 'info').mockImplementation(() => {});
    for (const email of ['staff.a@test', 'nobody@test', '  STAFF.A@test ']) {
      const res = await ask(email);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ ok: true });
    }
    const lines = mail.mock.calls.map((c) => String(c[0]));
    expect(lines.filter((l) => l.includes('sign-in code 123456'))).toHaveLength(2);
    expect(lines.every((l) => !l.includes('nobody@test'))).toBe(true);
    mail.mockRestore();
  });

  it('signs in with the right code once, and refuses it the second time', async () => {
    await ask('staff.a@test');
    const ok = await verify('staff.a@test', '123456');
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ home: '/b/pulikkal', user: { email: 'staff.a@test' } });
    expect((await verify('staff.a@test', '123456')).code).toBe('CODE_INVALID');
  });

  it('kills the code after five wrong tries and knows nothing about an unlisted address or no code', async () => {
    await ask('staff.a@test');
    for (let i = 0; i < 5; i += 1)
      expect((await verify('staff.a@test', '000000')).code).toBe('CODE_INVALID');
    expect((await verify('staff.a@test', '123456')).code).toBe('CODE_INVALID');
    expect((await verify('nobody@test', '123456')).code).toBe('CODE_INVALID');
    expect((await verify('staff.b@test', '123456')).code).toBe('CODE_INVALID');
    expect(
      (
        await call('/api/auth/code/verify', {
          email: 'staff.a@test',
          code: '12345',
          login_slug: 'pulikkal',
          client: 'web',
        })
      ).status,
    ).toBe(400);
  });

  it('signs a branch user in on the owner login page, in their own branch (D-145)', async () => {
    await ask('staff.a@test');
    const onAdmin = await verify('staff.a@test', '123456', 'admin');
    expect(onAdmin.status).toBe(200);
    expect(onAdmin.body.home).toBe('/b/pulikkal');
    // The sign-in used the code up.
    expect((await verify('staff.a@test', '123456')).code).toBe('CODE_INVALID');
  });
});
