import { env, SELF } from 'cloudflare:test';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

describe('Phase 6 Salary (EP-STF-05..08 · T-SAL-01..07)', () => {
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

  it('T-SAL-01..07: payable overrides, advance/salary/bonus, void restore, soft rules, join/next month bounds and overview', async () => {
    const staff = await signInAs('staff.a@test');

    // Give Arun a join_date of 2026-08-10 for T-SAL-05
    await SELF.fetch('http://example.com/api/staff/1', {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ join_date: '2026-08-10' }),
    });

    // T-SAL-01: Read Dec 2026 payable 18,000 with no salary_months row yet
    const initSal = await SELF.fetch('http://example.com/api/staff/1/salary?year=2026', {
      headers: authHeaders(staff),
    });
    expect(initSal.status).toBe(200);
    const initBody = (await initSal.json()) as {
      months: { month: string; payable_paise: number; paid_paise: number; pending_paise: number }[];
    };
    const dec = initBody.months.find((m) => m.month === '2026-12')!;
    expect(dec.payable_paise).toBe(1800000);
    expect(
      await env.DB_BRANCH_PULIKKAL.prepare('SELECT COUNT(*) AS c FROM salary_months').first<{
        c: number;
      }>(),
    ).toEqual({ c: 0 });

    // Set payable 17,000 with note -> saved + salary.payable_set audit row
    const putOk = await SELF.fetch('http://example.com/api/staff/1/salary/2026-12', {
      method: 'PUT',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ payable_paise: 1700000, note: 'Absent 2 days' }),
    });
    expect(putOk.status).toBe(200);
    const auditPayable = await env.DB_BRANCH_PULIKKAL.prepare(
      `SELECT action FROM audit_log WHERE action = 'salary.payable_set' ORDER BY id DESC LIMIT 1`,
    ).first<{ action: string }>();
    expect(auditPayable?.action).toBe('salary.payable_set');

    // Set payable 16,000 with no note -> 400 VALIDATION
    const putBad = await SELF.fetch('http://example.com/api/staff/1/salary/2026-12', {
      method: 'PUT',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ payable_paise: 1600000 }),
    });
    expect(putBad.status).toBe(400);

    // Restore Dec payable to 18,000
    await SELF.fetch('http://example.com/api/staff/1/salary/2026-12', {
      method: 'PUT',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ payable_paise: 1800000, note: 'Restore full salary' }),
    });

    // T-SAL-01 second half: first payment for Suresh (id=2) creates salary_months row automatically
    const sureshFirst = await SELF.fetch('http://example.com/api/staff/2/salary-payments', {
      method: 'POST',
      headers: authHeaders(staff, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'sal-suresh-1',
      }),
      body: JSON.stringify({
        salary_kind: 'advance',
        salary_month: '2026-11',
        amount_paise: 200000,
        method: 'cash',
        txn_date: '2026-12-10',
      }),
    });
    expect(sureshFirst.status).toBe(200);
    const sureshMonthRow = await env.DB_BRANCH_PULIKKAL.prepare(
      `SELECT payable_paise FROM salary_months WHERE staff_id = 2 AND month = '2026-11'`,
    ).first<{ payable_paise: number }>();
    expect(sureshMonthRow?.payable_paise).toBe(1600000);

    // T-SAL-02: Arun December advance 5,000 + salary 13,000 -> paid 18,000, pending 0; void advance -> pending 5,000
    const advRes = await SELF.fetch('http://example.com/api/staff/1/salary-payments', {
      method: 'POST',
      headers: authHeaders(staff, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'sal-arun-adv',
      }),
      body: JSON.stringify({
        salary_kind: 'advance',
        salary_month: '2026-12',
        amount_paise: 500000,
        method: 'cash',
        txn_date: '2026-12-10',
      }),
    });
    expect(advRes.status).toBe(200);
    const advTxnId = ((await advRes.json()) as { transaction: { id: number } }).transaction.id;

    const salRes = await SELF.fetch('http://example.com/api/staff/1/salary-payments', {
      method: 'POST',
      headers: authHeaders(staff, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'sal-arun-sal',
      }),
      body: JSON.stringify({
        salary_kind: 'salary',
        salary_month: '2026-12',
        amount_paise: 1300000,
        method: 'bank',
        txn_date: '2026-12-20',
      }),
    });
    expect(salRes.status).toBe(200);
    const salBody = (await salRes.json()) as {
      month: { paid_paise: number; pending_paise: number };
    };
    expect(salBody.month.paid_paise).toBe(1800000);
    expect(salBody.month.pending_paise).toBe(0);

    // T-SAL-04: Salary 1,000 above payable -> 409 SALARY_EXCEEDS_PAYABLE, confirm -> saved
    const exceedRes = await SELF.fetch('http://example.com/api/staff/1/salary-payments', {
      method: 'POST',
      headers: authHeaders(staff, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'sal-arun-exc-1',
      }),
      body: JSON.stringify({
        salary_kind: 'salary',
        salary_month: '2026-12',
        amount_paise: 100000,
        method: 'cash',
        txn_date: '2026-12-20',
      }),
    });
    expect(exceedRes.status).toBe(409);
    const exceedErr = (await exceedRes.json()) as {
      error: { code: string; confirm: { code: string }[] };
    };
    expect(exceedErr.error.confirm[0].code).toBe('SALARY_EXCEEDS_PAYABLE');

    const exceedOk = await SELF.fetch('http://example.com/api/staff/1/salary-payments', {
      method: 'POST',
      headers: authHeaders(staff, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'sal-arun-exc-2',
      }),
      body: JSON.stringify({
        salary_kind: 'salary',
        salary_month: '2026-12',
        amount_paise: 100000,
        method: 'cash',
        txn_date: '2026-12-20',
        confirm: ['SALARY_EXCEEDS_PAYABLE'],
      }),
    });
    expect(exceedOk.status).toBe(200);

    // Void the extra 1,000 and void the 5,000 advance
    const extraId = ((await exceedOk.json()) as { transaction: { id: number } }).transaction.id;
    await SELF.fetch(`http://example.com/api/transactions/${extraId}/void`, {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason: 'Reversed extra test' }),
    });
    await SELF.fetch(`http://example.com/api/transactions/${advTxnId}/void`, {
      method: 'POST',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason: 'Advance void test' }),
    });

    const afterVoid = (await (
      await SELF.fetch('http://example.com/api/staff/1/salary?year=2026', {
        headers: authHeaders(staff),
      })
    ).json()) as { months: { month: string; paid_paise: number; pending_paise: number }[] };
    const decAfter = afterVoid.months.find((m) => m.month === '2026-12')!;
    expect(decAfter.paid_paise).toBe(1300000);
    expect(decAfter.pending_paise).toBe(500000);

    // T-SAL-03: Bonus 2,000 on Priya (id=3) does not reduce pending
    const bonusRes = await SELF.fetch('http://example.com/api/staff/3/salary-payments', {
      method: 'POST',
      headers: authHeaders(staff, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'sal-priya-bonus',
      }),
      body: JSON.stringify({
        salary_kind: 'bonus',
        salary_month: '2026-12',
        amount_paise: 200000,
        method: 'cash',
        txn_date: '2026-12-20',
      }),
    });
    expect(bonusRes.status).toBe(200);
    const bonusBody = (await bonusRes.json()) as {
      month: { bonus_paise: number; pending_paise: number };
    };
    expect(bonusBody.month.bonus_paise).toBe(200000);
    expect(bonusBody.month.pending_paise).toBe(1500000);

    // T-SAL-05: Join date 2026-08-10 -> 2026-07 refused, 2027-01 saved, 2027-02 refused
    expect(
      (
        await SELF.fetch('http://example.com/api/staff/1/salary-payments', {
          method: 'POST',
          headers: authHeaders(staff, {
            'Content-Type': 'application/json',
            'Idempotency-Key': 'sal-before-join',
          }),
          body: JSON.stringify({
            salary_kind: 'salary',
            salary_month: '2026-07',
            amount_paise: 100000,
            method: 'cash',
            txn_date: '2026-12-20',
          }),
        })
      ).status,
    ).toBe(400);

    expect(
      (
        await SELF.fetch('http://example.com/api/staff/1/salary-payments', {
          method: 'POST',
          headers: authHeaders(staff, {
            'Content-Type': 'application/json',
            'Idempotency-Key': 'sal-next-month',
          }),
          body: JSON.stringify({
            salary_kind: 'advance',
            salary_month: '2027-01',
            amount_paise: 100000,
            method: 'cash',
            txn_date: '2026-12-20',
          }),
        })
      ).status,
    ).toBe(200);

    expect(
      (
        await SELF.fetch('http://example.com/api/staff/1/salary-payments', {
          method: 'POST',
          headers: authHeaders(staff, {
            'Content-Type': 'application/json',
            'Idempotency-Key': 'sal-too-far',
          }),
          body: JSON.stringify({
            salary_kind: 'advance',
            salary_month: '2027-02',
            amount_paise: 100000,
            method: 'cash',
            txn_date: '2026-12-20',
          }),
        })
      ).status,
    ).toBe(400);

    // T-SAL-06: Changing monthly_salary_paise leaves existing salary_months rows untouched, and inactive triggers STAFF_INACTIVE
    await SELF.fetch('http://example.com/api/staff/2', {
      method: 'PATCH',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ monthly_salary_paise: 2000000, active: false }),
    });
    const sureshYr = (await (
      await SELF.fetch('http://example.com/api/staff/2/salary?year=2026', {
        headers: authHeaders(staff),
      })
    ).json()) as { months: { month: string; payable_paise: number }[] };
    expect(sureshYr.months.find((m) => m.month === '2026-11')?.payable_paise).toBe(1600000);
    expect(sureshYr.months.find((m) => m.month === '2026-12')?.payable_paise).toBe(2000000);

    const inactivePay = await SELF.fetch('http://example.com/api/staff/2/salary-payments', {
      method: 'POST',
      headers: authHeaders(staff, {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'sal-inactive',
      }),
      body: JSON.stringify({
        salary_kind: 'salary',
        salary_month: '2026-12',
        amount_paise: 100000,
        method: 'cash',
        txn_date: '2026-12-20',
      }),
    });
    expect(inactivePay.status).toBe(409);
    const inactErr = (await inactivePay.json()) as { error: { confirm: { code: string }[] } };
    expect(inactErr.error.confirm[0].code).toBe('STAFF_INACTIVE');

    // T-SAL-07: Salary overview sums match items
    const ovRes = await SELF.fetch('http://example.com/api/salary?month=2026-12', {
      headers: authHeaders(staff),
    });
    expect(ovRes.status).toBe(200);
    const ov = (await ovRes.json()) as {
      items: {
        payable_paise: number;
        paid_paise: number;
        pending_paise: number;
        bonus_paise: number;
      }[];
      totals: {
        payable_paise: number;
        paid_paise: number;
        pending_paise: number;
        bonus_paise: number;
      };
    };
    expect(ov.totals.payable_paise).toBe(ov.items.reduce((s, i) => s + i.payable_paise, 0));
    expect(ov.totals.paid_paise).toBe(ov.items.reduce((s, i) => s + i.paid_paise, 0));
    expect(ov.totals.pending_paise).toBe(ov.items.reduce((s, i) => s + i.pending_paise, 0));
    expect(ov.totals.bonus_paise).toBe(ov.items.reduce((s, i) => s + i.bonus_paise, 0));
  });
});
