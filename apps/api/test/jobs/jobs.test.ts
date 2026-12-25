import { env, SELF } from 'cloudflare:test';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

describe('Phase 6 Paperwork Jobs (EP-JOB-01..06 · T-JOB-02..08)', () => {
  beforeAll(async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    await seedTestDatabases(env);
  });

  beforeEach(() => {
    setTestClock(DEFAULT_TEST_CLOCK);
  });

  afterAll(() => {
    resetTestClock();
  });

  it('T-JOB-07 & T-JOB-08: filters, totals, job detail and other_income consistency across dashboard, overview and income statement', async () => {
    const staff = await signInAs('staff.a@test');
    const owner = await signInAs('owner@test');

    const allRes = await SELF.fetch('http://example.com/api/jobs', { headers: authHeaders(staff) });
    expect(allRes.status).toBe(200);
    const all = (await allRes.json()) as {
      items: { id: number; status: string }[];
      totals: { count: number; agreed_paise: number; paid_paise: number; balance_paise: number };
    };
    expect(all.items).toHaveLength(6);
    expect(all.totals).toEqual({
      count: 6,
      agreed_paise: 480000,
      paid_paise: 280000,
      balance_paise: 220000,
    });

    const delivered = (await (
      await SELF.fetch('http://example.com/api/jobs?status=delivered', {
        headers: authHeaders(staff),
      })
    ).json()) as { items: { id: number }[] };
    expect(delivered.items.map((j) => j.id).sort()).toEqual([4, 6]);

    const hp = (await (
      await SELF.fetch('http://example.com/api/jobs?kind=HP', { headers: authHeaders(staff) })
    ).json()) as { items: { id: number }[] };
    expect(hp.items.map((j) => j.id)).toEqual([3]);

    const byPhone = (await (
      await SELF.fetch('http://example.com/api/jobs?q=9847000103', { headers: authHeaders(staff) })
    ).json()) as { items: { id: number }[] };
    expect(byPhone.items.map((j) => j.id)).toEqual([3]);

    const byVeh = (await (
      await SELF.fetch('http://example.com/api/jobs?q=kl10bb', { headers: authHeaders(staff) })
    ).json()) as { items: { id: number }[] };
    expect(byVeh.items.map((j) => j.id)).toEqual([2]);

    const byDate = (await (
      await SELF.fetch('http://example.com/api/jobs?from=2026-12-19&to=2026-12-19', {
        headers: authHeaders(staff),
      })
    ).json()) as { items: { id: number }[] };
    expect(byDate.items.map((j) => j.id)).toEqual([1]);

    // J06 detail: 2 payments (1 voided), paid 300, balance 200
    const j06Res = await SELF.fetch('http://example.com/api/jobs/6', { headers: authHeaders(staff) });
    expect(j06Res.status).toBe(200);
    const j06 = (await j06Res.json()) as {
      job: { paid_paise: number; balance_paise: number };
      payments: { amount_paise: number; voided_at: string | null }[];
    };
    expect(j06.payments).toHaveLength(2);
    expect(j06.job.paid_paise).toBe(30000);
    expect(j06.job.balance_paise).toBe(20000);

    // T-JOB-08: other_income_paise = 280000 in dashboard, admin overview and income-statement
    const dash = (await (
      await SELF.fetch('http://example.com/api/dashboard?month=2026-12', {
        headers: authHeaders(staff),
      })
    ).json()) as { month: { other_income_paise: number } };
    expect(dash.month.other_income_paise).toBe(280000);

    const overview = (await (
      await SELF.fetch('http://example.com/api/admin/overview?month=2026-12', {
        headers: authHeaders(owner),
      })
    ).json()) as { branches: { branch: { slug: string }; month: { other_income_paise: number } }[] };
    const pulikkalOv = overview.branches.find((b) => b.branch.slug === 'pulikkal')!;
    expect(pulikkalOv.month.other_income_paise).toBe(280000);

    const incStmt = (await (
      await SELF.fetch(
        'http://example.com/api/reports/income-statement?from=2026-12-01&to=2026-12-31',
        { headers: authHeaders(staff) },
      )
    ).json()) as { rows: { other_income_paise: number }[] };
    expect(incStmt.rows[0].other_income_paise).toBe(280000);
  });

  it('T-JOB-02..06: create with payment, idempotency, payments, edits, status transitions and payment void without wa_outbox', async () => {
    const staff = await signInAs('staff.a@test');
    const outboxBefore = await env.DB_BRANCH_PULIKKAL.prepare(
      'SELECT COUNT(*) AS c FROM wa_outbox',
    ).first<{ c: number }>();

    // T-JOB-02: Create with default fee, then with custom fee + payment, replay, and invalid cases
    const createDefault = await SELF.fetch('http://example.com/api/jobs', {
      method: 'POST',
      headers: authHeaders(staff, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'job-02-def',
      }),
      body: JSON.stringify({
        customer_name: 'Ramesh Babu',
        phone: '09847 000 107',
        kind: 'RC',
      }),
    });
    expect(createDefault.status).toBe(200);
    const defBody = (await createDefault.json()) as {
      job: { phone: string; agreed_fee_paise: number; status: string };
    };
    expect(defBody.job.phone).toBe('9847000107');
    expect(defBody.job.agreed_fee_paise).toBe(100000);
    expect(defBody.job.status).toBe('received');

    const withPayPayload = {
      customer_name: 'Sita Devi',
      phone: '9847000108',
      kind: 'RC',
      agreed_fee_paise: 120000,
      payment: { amount_paise: 50000, method: 'cash' },
    };
    const createWithPay = await SELF.fetch('http://example.com/api/jobs', {
      method: 'POST',
      headers: authHeaders(staff, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'job-02-pay',
      }),
      body: JSON.stringify(withPayPayload),
    });
    expect(createWithPay.status).toBe(200);
    const withPayBody = (await createWithPay.json()) as {
      job: { id: number; paid_paise: number; balance_paise: number };
      payments: { link: { kind: string; id: number } }[];
    };
    expect(withPayBody.job.paid_paise).toBe(50000);
    expect(withPayBody.job.balance_paise).toBe(70000);
    expect(withPayBody.payments[0].link).toEqual({ kind: 'job', id: withPayBody.job.id });

    const replay = await SELF.fetch('http://example.com/api/jobs', {
      method: 'POST',
      headers: authHeaders(staff, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'job-02-pay',
      }),
      body: JSON.stringify(withPayPayload),
    });
    expect(replay.headers.get('Idempotent-Replay')).toBe('true');

    // Payment > agreed -> 422 AMOUNT_EXCEEDS_BALANCE
    const overPay = await SELF.fetch('http://example.com/api/jobs', {
      method: 'POST',
      headers: authHeaders(staff, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'job-02-over',
      }),
      body: JSON.stringify({
        customer_name: 'Over',
        phone: '9847000109',
        kind: 'RC',
        agreed_fee_paise: 120000,
        payment: { amount_paise: 200000, method: 'cash' },
      }),
    });
    expect(overPay.status).toBe(422);

    // Invalid kind, phone, future received_on -> 400
    for (const bad of [
      { customer_name: 'Bad', phone: '9847000110', kind: 'NOPE' },
      { customer_name: 'Bad', phone: '123456789', kind: 'RC' },
      { customer_name: 'Bad', phone: '9847000110', kind: 'RC', received_on: '2026-12-21' },
    ]) {
      expect(
        (
          await SELF.fetch('http://example.com/api/jobs', {
            method: 'POST',
            headers: authHeaders(staff, {
              'Content-Type': 'application/json',
              'Idempotency-Key': `job-02-bad-${JSON.stringify(bad)}`,
            }),
            body: JSON.stringify(bad),
          })
        ).status,
      ).toBe(400);
    }

    // T-JOB-03: Payments on J02 (1,000 fee, 500 paid)
    expect(
      (
        await SELF.fetch('http://example.com/api/jobs/2/payments', {
          method: 'POST',
          headers: authHeaders(staff, {
            'Content-Type': 'application/json',
            'Idempotency-Key': 'job-03-600',
          }),
          body: JSON.stringify({ amount_paise: 60000, method: 'cash' }),
        })
      ).status,
    ).toBe(422);

    const j02Pay = await SELF.fetch('http://example.com/api/jobs/2/payments', {
      method: 'POST',
      headers: authHeaders(staff, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'job-03-500',
      }),
      body: JSON.stringify({ amount_paise: 50000, method: 'upi' }),
    });
    expect(j02Pay.status).toBe(200);
    const j02PayBody = (await j02Pay.json()) as {
      job: { paid_paise: number; balance_paise: number };
      payment: { id: number };
    };
    expect(j02PayBody.job.paid_paise).toBe(100000);
    expect(j02PayBody.job.balance_paise).toBe(0);

    // Cancelled J05 refuses payment -> 409; future date -> 400
    expect(
      (
        await SELF.fetch('http://example.com/api/jobs/5/payments', {
          method: 'POST',
          headers: authHeaders(staff, {
            'Content-Type': 'application/json',
            'Idempotency-Key': 'job-03-j05',
          }),
          body: JSON.stringify({ amount_paise: 10000, method: 'cash' }),
        })
      ).status,
    ).toBe(409);

    expect(
      (
        await SELF.fetch('http://example.com/api/jobs/1/payments', {
          method: 'POST',
          headers: authHeaders(staff, {
            'Content-Type': 'application/json',
            'Idempotency-Key': 'job-03-future',
          }),
          body: JSON.stringify({ amount_paise: 10000, method: 'cash', txn_date: '2026-12-21' }),
        })
      ).status,
    ).toBe(400);

    // T-JOB-04: Edit job fee below paid -> 422 FEE_BELOW_PAID; valid update -> 200; J05 cancelled -> 409 WRONG_STATUS
    const feeLow = await SELF.fetch('http://example.com/api/jobs/2', {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ agreed_fee_paise: 40000 }),
    });
    expect(feeLow.status).toBe(422);
    expect(((await feeLow.json()) as { error: { code: string } }).error.code).toBe(
      'FEE_BELOW_PAID',
    );

    const editOk = await SELF.fetch('http://example.com/api/jobs/2', {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ agreed_fee_paise: 120000, phone: '9847000199' }),
    });
    expect(editOk.status).toBe(200);

    expect(
      (
        await SELF.fetch('http://example.com/api/jobs/5', {
          method: 'PATCH',
          headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ note: 'Cannot edit cancelled' }),
        })
      ).status,
    ).toBe(409);

    // T-JOB-05: Forward status moves, no backward move, delivered cannot cancel, cancel requires reason
    expect(
      (
        await SELF.fetch('http://example.com/api/jobs/1', {
          method: 'PATCH',
          headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ status: 'finished' }),
        })
      ).status,
    ).toBe(200);

    expect(
      (
        await SELF.fetch('http://example.com/api/jobs/1', {
          method: 'PATCH',
          headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ status: 'submitted' }),
        })
      ).status,
    ).toBe(409);

    expect(
      (
        await SELF.fetch('http://example.com/api/jobs/2', {
          method: 'PATCH',
          headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ status: 'cancelled' }),
        })
      ).status,
    ).toBe(400);

    const cancelJ02 = await SELF.fetch('http://example.com/api/jobs/2', {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ status: 'cancelled', cancel_reason: 'Customer cancelled work' }),
    });
    expect(cancelJ02.status).toBe(200);
    expect(((await cancelJ02.json()) as { job: { balance_paise: number } }).job.balance_paise).toBe(
      0,
    );

    expect(
      (
        await SELF.fetch('http://example.com/api/jobs/4', {
          method: 'PATCH',
          headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ status: 'cancelled', cancel_reason: 'Too late to cancel' }),
        })
      ).status,
    ).toBe(409);

    expect(
      (
        await SELF.fetch('http://example.com/api/jobs/3', {
          method: 'PATCH',
          headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ status: 'delivered' }),
        })
      ).status,
    ).toBe(200);

    // T-JOB-06: Void payment on J02 (txn 6), double void -> 409, cross-job txn -> 404, void on J05 (txn 9) -> 200
    const void6 = await SELF.fetch('http://example.com/api/jobs/2/payments/6/void', {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason: 'Refunded to customer' }),
    });
    expect(void6.status).toBe(200);

    expect(
      (
        await SELF.fetch('http://example.com/api/jobs/2/payments/6/void', {
          method: 'POST',
          headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ reason: 'Duplicate void attempt' }),
        })
      ).status,
    ).toBe(409);

    expect(
      (
        await SELF.fetch('http://example.com/api/jobs/2/payments/7/void', {
          method: 'POST',
          headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ reason: 'Wrong job URL check' }),
        })
      ).status,
    ).toBe(404);

    expect(
      (
        await SELF.fetch('http://example.com/api/jobs/5/payments/9/void', {
          method: 'POST',
          headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ reason: 'Returned advance after cancel' }),
        })
      ).status,
    ).toBe(200);

    const outboxAfter = await env.DB_BRANCH_PULIKKAL.prepare(
      'SELECT COUNT(*) AS c FROM wa_outbox',
    ).first<{ c: number }>();
    expect(outboxAfter?.c).toBe(outboxBefore?.c);
  });
});
