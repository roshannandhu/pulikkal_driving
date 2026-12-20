import { describe, expect, it } from 'vitest';
import {
  authGoogleRequestSchema,
  healthResponseSchema,
  testSessionRequestSchema,
} from './auth';

describe('auth schemas', () => {
  it('T-VAL-01 rejects unknown keys in strict mode and accepts docs/13 §2 seed emails', () => {
    const res = healthResponseSchema.safeParse({ ok: true, time: '2026-12-20T04:30:00Z', extra: 1 });
    expect(res.success).toBe(false);

    const testReq = testSessionRequestSchema.safeParse({ email: 'owner@test', extra: true });
    expect(testReq.success).toBe(false);

    expect(testSessionRequestSchema.safeParse({ email: 'owner@test' }).success).toBe(true);
    expect(testSessionRequestSchema.safeParse({ email: 'staff.a@test', client: 'android' }).success).toBe(true);
    expect(testSessionRequestSchema.safeParse({ email: 'not-an-email' }).success).toBe(false);
  });

  it('T-AUTH-04 enforces desktop state length and android-only app login_slug', () => {
    expect(
      authGoogleRequestSchema.safeParse({
        credential: 'tok',
        login_slug: 'app',
        client: 'web',
      }).success,
    ).toBe(false);

    expect(
      authGoogleRequestSchema.safeParse({
        credential: 'tok',
        login_slug: 'app',
        client: 'android',
      }).success,
    ).toBe(true);

    expect(
      authGoogleRequestSchema.safeParse({
        credential: 'tok',
        login_slug: 'pulikkal',
        client: 'desktop',
        state: 'short',
      }).success,
    ).toBe(false);

    expect(
      authGoogleRequestSchema.safeParse({
        credential: 'tok',
        login_slug: 'pulikkal',
        client: 'desktop',
        state: 'a'.repeat(43),
      }).success,
    ).toBe(true);
  });
});
