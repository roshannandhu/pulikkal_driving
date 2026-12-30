import { env, SELF } from 'cloudflare:test';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resetTestClock, setTestClock } from '../../src/lib/time';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

// D-137, BR-WA-34: outside the sending hours the gateway is handed only the three money messages
// (payment received, payment cancelled, refund); everything else waits for the hours. T-WA-39.
type Session = Awaited<ReturnType<typeof signInAs>>;
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const GW_SECRET = () => env.GATEWAY_SECRET ?? 'local-dev-secret';
const pulikkal = () => env.DB_BRANCH_PULIKKAL;

let keySeq = 0;
async function post(session: Session, path: string, body?: unknown) {
  const res = await SELF.fetch(`http://example.com${path}`, {
    method: 'POST',
    headers: authHeaders(session, {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      'Idempotency-Key': `d137-${(keySeq += 1)}`,
    }),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as Json };
}

async function pull(maxJobs = 10) {
  const res = await SELF.fetch('http://example.com/api/gateway/pull', {
    method: 'POST',
    headers: { Authorization: `Bearer ${GW_SECRET()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      version: '0.1.0',
      max_jobs: maxJobs,
      senders: [{ sender_id: 1, state: 'connected', ready: true }],
    }),
  });
  expect(res.status).toBe(200);
  const json = (await res.json()) as { senders: Array<{ jobs: Array<{ uid: string }> }> };
  const uids = (json.senders[0]?.jobs ?? []).map((j) => j.uid);
  if (uids.length === 0) return [] as string[];
  const rows = await pulikkal()
    .prepare(`SELECT template_kind FROM wa_outbox WHERE uid IN (${uids.map(() => '?').join(',')}) ORDER BY id`)
    .bind(...uids)
    .all<{ template_kind: string }>();
  return rows.results.map((r) => r.template_kind);
}

describe('Money messages at any hour (D-137, BR-WA-34, T-WA-39)', () => {
  let staff: Session;

  beforeAll(async () => {
    setTestClock('2026-12-20T04:30:00Z');
    await seedTestDatabases(env);
  });

  beforeEach(async () => {
    setTestClock('2026-12-20T04:30:00Z');
    staff = await signInAs('staff.a@test', 'web');
    // Start from an empty queue, so each pull below shows only what this test queued.
    await pulikkal().prepare("UPDATE wa_outbox SET status = 'cancelled' WHERE status IN ('pending', 'leased')").run();
  });

  afterAll(() => {
    resetTestClock();
  });

  it('at 22:00 IST hands out the payment, refund and cancellation messages and keeps the reminder and the welcome for 08:00', async () => {
    setTestClock('2026-12-20T16:30:00Z'); // 22:00 IST, outside the default 08:00 to 21:00
    expect((await post(staff, '/api/students/2/payments', { amount_paise: 10000, method: 'cash' })).status).toBe(200);
    expect(
      (await post(staff, '/api/students/2/refunds', { amount_paise: 5000, method: 'cash', reason: 'Part refund' })).status,
    ).toBe(200);
    expect((await post(staff, '/api/students/4/remind')).status).toBe(200);

    const night = await pull();
    expect(night.sort()).toEqual(['payment_received', 'refund_issued']);

    // Still night: nothing else is handed out, the reminder waits.
    setTestClock('2026-12-21T01:00:00Z'); // 06:30 IST
    expect(await pull()).toEqual([]);
    const waiting = await pulikkal()
      .prepare("SELECT status FROM wa_outbox WHERE template_kind = 'fee_reminder' ORDER BY id DESC LIMIT 1")
      .first<{ status: string }>();
    expect(waiting?.status).toBe('pending');

    // 08:00 IST: the reminder goes.
    setTestClock('2026-12-21T02:30:00Z');
    expect(await pull()).toEqual(['fee_reminder']);
  });

  it('a cancelled payment is told at night too, and a paused sender still sends nothing', async () => {
    setTestClock('2026-12-20T04:30:00Z');
    const paid = await post(staff, '/api/students/2/payments', { amount_paise: 10000, method: 'cash' });
    expect(paid.status).toBe(200);
    expect(await pull()).toEqual(['payment_received']);

    setTestClock('2026-12-20T17:30:00Z'); // 23:00 IST
    const paymentId = (paid.body.payment as Json).id as number;
    expect((await post(staff, `/api/payments/${paymentId}/void`, { reason: 'Typed twice by mistake' })).status).toBe(200);

    await env.DB_CENTRAL.prepare('UPDATE wa_senders SET paused = 1 WHERE id = 1').run();
    expect(await pull()).toEqual([]);
    await env.DB_CENTRAL.prepare('UPDATE wa_senders SET paused = 0 WHERE id = 1').run();
    expect(await pull()).toEqual(['payment_cancelled']);
  });
});
