import { describe, expect, it } from 'vitest';
import {
  authPasswordRequestSchema,
  authResetRequestSchema,
  mePasswordRequestSchema,
  meResponseSchema,
  meUsernameRequestSchema,
  usernameSchema,
} from './auth';

// D-115: sign-in with a password.
describe('password sign-in schemas (D-115)', () => {
  it('lower-cases the login and keeps the login-page rules of EP-AUTH-01', () => {
    const ok = authPasswordRequestSchema.parse({
      login: ' Staff.A@Test ',
      password: 'x',
      login_slug: 'pulikkal',
      client: 'web',
    });
    expect(ok.login).toBe('staff.a@test');
    expect(
      authPasswordRequestSchema.safeParse({ login: 'a', password: 'x', login_slug: 'app', client: 'web' }).success,
    ).toBe(false);
    expect(
      authPasswordRequestSchema.safeParse({ login: '', password: 'x', login_slug: 'app', client: 'android' }).success,
    ).toBe(false);
  });

  it('takes a user ID of 4 to 20 small letters, numbers, dots and underscores, never an email', () => {
    expect(usernameSchema.parse('Arun_K.1')).toBe('arun_k.1');
    for (const bad of ['abc', 'a'.repeat(21), 'arun@gmail.com', 'arun k', 'arun-k']) {
      expect(usernameSchema.safeParse(bad).success, bad).toBe(false);
    }
    expect(meUsernameRequestSchema.parse({ username: null }).username).toBeNull();
  });

  it('takes a new password of 8 to 72 characters', () => {
    expect(mePasswordRequestSchema.safeParse({ new_password: '1234567' }).success).toBe(false);
    expect(mePasswordRequestSchema.safeParse({ new_password: 'x'.repeat(73) }).success).toBe(false);
    expect(mePasswordRequestSchema.safeParse({ new_password: '12345678' }).success).toBe(true);
    expect(authResetRequestSchema.safeParse({ token: 'short', new_password: '12345678' }).success).toBe(false);
  });

  it('needs username and has_password on the /api/me answer', () => {
    const me = {
      user: {
        id: 1, email: 'owner@test', name: 'Owner', role: 'super_admin', branch_slug: null,
        staff_id: null, picture_url: null, active: true, last_login_at: null,
      },
      branches: [],
      instructor: null,
    };
    expect(meResponseSchema.safeParse(me).success).toBe(false);
    expect(meResponseSchema.safeParse({ ...me, username: null, has_password: false }).success).toBe(true);
  });
});
