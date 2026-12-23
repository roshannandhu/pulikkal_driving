import { env, SELF } from 'cloudflare:test';
import { healthResponseSchema } from '@pulikkal/shared/schemas/auth';
import { afterEach, describe, expect, it } from 'vitest';
import { uid } from './lib/ids';
import { DEFAULT_TEST_CLOCK, nowISO, resetTestClock, setTestClock } from './lib/time';

describe('API skeleton (P0-T09)', () => {
  afterEach(() => {
    resetTestClock();
  });

  it('EP-AUTH-06 GET /api/health returns { ok: true, time } in the Workers pool', async () => {
    setTestClock(DEFAULT_TEST_CLOCK);

    const res = await SELF.fetch('http://example.com/api/health');
    expect(res.status).toBe(200);

    const json = await res.json();
    const parsed = healthResponseSchema.parse(json);
    expect(parsed).toEqual({
      ok: true,
      time: '2026-12-20T04:30:00.000Z',
    });
  });

  it('executes queries against local D1 in the Workers pool with no migrations yet', async () => {
    const row = await env.DB_CENTRAL.prepare('SELECT 1 AS ok').first<{ ok: number }>();
    expect(row).toEqual({ ok: 1 });
  });

  it('supports setTestClock and uid()', () => {
    setTestClock('2026-12-25T10:00:00Z');
    expect(nowISO()).toBe('2026-12-25T10:00:00.000Z');
    resetTestClock();
    expect(nowISO()).not.toBe('2026-12-25T10:00:00.000Z');

    const first = uid();
    const second = uid();
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    expect(second).not.toBe(first);
  });
});
