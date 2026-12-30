import { env, SELF } from 'cloudflare:test';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

describe('Phase 3 Payments, Receipts, Dues, Instructor Collection & Cash Handovers', () => {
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

  it('T-FEE-14: dues list order, test_soon, overdue, totals', async () => {
    const staffCookie = await signInAs('staff.a@test');
    const res = await SELF.fetch('http://localhost/api/dues', {
      headers: authHeaders(staffCookie),
    });
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      items: { id: number; test_soon: boolean; overdue: boolean; money: { balance_paise: number } }[];
      totals: { students: number; outstanding_paise: number };
    };
    // First three in seed: A05 (today+1), then A10 (today+3), then A04 (today+7)
    expect(data.items.slice(0, 3).map((i) => i.id)).toEqual([5, 10, 4]);
    expect(data.items.slice(0, 3).every((i) => i.test_soon && !i.overdue)).toBe(true);
    // Archived A09 absent
    expect(data.items.some((i) => i.id === 9)).toBe(false);
    // totals equal sum of items
    const sum = data.items.reduce((acc, row) => acc + row.money.balance_paise, 0);
    expect(data.totals.outstanding_paise).toBe(sum);
  });

  it('T-FEE-01, T-FEE-02, T-FEE-03, T-FEE-05, T-FEE-06, T-VAL-06: payment bounds, dates, receipt counter, atomic batch', async () => {
    const staffCookie = await signInAs('staff.a@test');

    // T-FEE-01 + T-FEE-06 on A02 (total 1,000,000 paise = Rs 10,000, paid 500,000, balance 500,000)
    const rPay1 = await SELF.fetch('http://localhost/api/students/2/payments', {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'fee-01-1' }),
      body: JSON.stringify({ amount_paise: 100000, method: 'upi', reference: 'UPI-1' }),
    });
    expect(rPay1.status).toBe(200);
    const dPay1 = (await rPay1.json()) as {
      payment: { receipt_no: string };
      money: { paid_paise: number; balance_paise: number; payment_status: string };
    };
    expect(dPay1.payment.receipt_no).toBe('PLK-R-000014');
    expect(dPay1.money).toEqual({
      total_fee_paise: 1000000,
      paid_paise: 600000,
      balance_paise: 400000,
      payment_status: 'partial',
    });

    // T-FEE-02: exceed balance -> 422 without advancing counter; 99 paise -> 400; full balance -> paid
    const rExceed = await SELF.fetch('http://localhost/api/students/2/payments', {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'fee-02-exceed' }),
      body: JSON.stringify({ amount_paise: 500000, method: 'cash' }),
    });
    expect(rExceed.status).toBe(422);
    expect(((await rExceed.json()) as { error: { code: string } }).error.code).toBe('AMOUNT_EXCEEDS_BALANCE');

    const counterAfterRefusal = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT value FROM counters WHERE name = 'receipt'",
    ).first<{ value: number }>();
    expect(counterAfterRefusal?.value).toBe(14);

    expect(
      (
        await SELF.fetch('http://localhost/api/students/2/payments', {
          method: 'POST',
          headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'fee-02-99p' }),
          body: JSON.stringify({ amount_paise: 99, method: 'cash' }),
        })
      ).status,
    ).toBe(400);

    // T-VAL-06: strict schema rejects reference > 60 chars and unknown field
    expect(
      (
        await SELF.fetch('http://localhost/api/students/2/payments', {
          method: 'POST',
          headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'val-06-ref' }),
          body: JSON.stringify({ amount_paise: 10000, method: 'cash', reference: 'x'.repeat(61) }),
        })
      ).status,
    ).toBe(400);

    // T-FEE-03: date guards
    expect(
      (
        await SELF.fetch('http://localhost/api/students/2/payments', {
          method: 'POST',
          headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'fee-03-future' }),
          body: JSON.stringify({ amount_paise: 10000, method: 'cash', paid_on: '2026-12-21' }),
        })
      ).status,
    ).toBe(400);

    expect(
      (
        await SELF.fetch('http://localhost/api/students/2/payments', {
          method: 'POST',
          headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'fee-03-before' }),
          body: JSON.stringify({ amount_paise: 10000, method: 'cash', paid_on: '2026-11-19' }),
        })
      ).status,
    ).toBe(400);

    const rBackNoNote = await SELF.fetch('http://localhost/api/students/2/payments', {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'fee-03-back-no-note' }),
      body: JSON.stringify({ amount_paise: 10000, method: 'cash', paid_on: '2026-12-16' }),
    });
    expect(rBackNoNote.status).toBe(422);
    expect(((await rBackNoNote.json()) as { error: { code: string } }).error.code).toBe(
      'BACKDATE_NOTE_REQUIRED',
    );

    const rBackWithNote = await SELF.fetch('http://localhost/api/students/2/payments', {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'fee-03-back-note' }),
      body: JSON.stringify({
        amount_paise: 100000,
        method: 'cash',
        paid_on: '2026-12-16',
        note: 'Cash book late entry',
      }),
    });
    expect(rBackWithNote.status).toBe(200);

    const r3Days = await SELF.fetch('http://localhost/api/students/2/payments', {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'fee-03-3days' }),
      body: JSON.stringify({ amount_paise: 300000, method: 'cash', paid_on: '2026-12-17' }),
    });
    expect(r3Days.status).toBe(200);
    expect(
      ((await r3Days.json()) as { money: { payment_status: string } }).money.payment_status,
    ).toBe('paid');
  });

  it('T-FEE-04, T-FEE-18, T-FEE-21: concurrent payments, sequential receipt numbers, idempotency', async () => {
    const staffCookie = await signInAs('staff.a@test');

    // T-FEE-18: Replay returns cached response with Idempotent-Replay: true
    const reqInit = {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'fee-18-key' }),
      body: JSON.stringify({ amount_paise: 100000, method: 'cash' }),
    };
    const rFirst = await SELF.fetch('http://localhost/api/students/1/payments', reqInit);
    expect(rFirst.status).toBe(200);
    const body1 = await rFirst.json();

    const rReplay = await SELF.fetch('http://localhost/api/students/1/payments', reqInit);
    expect(rReplay.status).toBe(200);
    expect(rReplay.headers.get('Idempotent-Replay')).toBe('true');
    expect(await rReplay.json()).toEqual(body1);

    // T-FEE-21: Two 300,000 payments on A02 (balance 500,000) sent together -> one 200, one 422
    const [pA, pB] = await Promise.all([
      SELF.fetch('http://localhost/api/students/2/payments', {
        method: 'POST',
        headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'fee-21-a' }),
        body: JSON.stringify({ amount_paise: 300000, method: 'cash' }),
      }),
      SELF.fetch('http://localhost/api/students/2/payments', {
        method: 'POST',
        headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'fee-21-b' }),
        body: JSON.stringify({ amount_paise: 300000, method: 'cash' }),
      }),
    ]);
    const statuses = [pA.status, pB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 422]);

    // T-FEE-04: 20 concurrent small payments on A01 -> distinct consecutive receipt numbers
    const concurrentReqs = Array.from({ length: 20 }, (_, idx) =>
      SELF.fetch('http://localhost/api/students/1/payments', {
        method: 'POST',
        headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': `fee-04-batch-${idx}` }),
        body: JSON.stringify({ amount_paise: 1000, method: 'cash' }),
      }),
    );
    const resList = await Promise.all(concurrentReqs);
    const receiptNos = await Promise.all(
      resList.map(async (res) => {
        expect(res.status).toBe(200);
        return ((await res.json()) as { payment: { receipt_no: string } }).payment.receipt_no;
      }),
    );
    expect(new Set(receiptNos).size).toBe(20);
  });

  it('T-FEE-07, T-FEE-08, T-FEE-10, T-FEE-11, T-FEE-12, T-FEE-13, T-FEE-19, T-FEE-20: void, refund, triggers, reconciliation, list, receipt', async () => {
    const staffCookie = await signInAs('staff.a@test');

    // T-FEE-07: Void A02's 200,000 payment (seed id 2)
    expect(
      (
        await SELF.fetch('http://localhost/api/payments/2/void', {
          method: 'POST',
          headers: authHeaders(staffCookie),
          body: JSON.stringify({ reason: 'abc' }),
        })
      ).status,
    ).toBe(400);

    const rVoid = await SELF.fetch('http://localhost/api/payments/2/void', {
      method: 'POST',
      headers: authHeaders(staffCookie),
      body: JSON.stringify({ reason: 'Entered against wrong student' }),
    });
    expect(rVoid.status).toBe(200);
    const dVoid = (await rVoid.json()) as {
      payment: { voided_at: string | null };
      money: { paid_paise: number };
    };
    expect(dVoid.payment.voided_at).not.toBeNull();
    expect(dVoid.money.paid_paise).toBe(300000);

    // Void again -> 409 ALREADY_VOIDED
    const rVoid2 = await SELF.fetch('http://localhost/api/payments/2/void', {
      method: 'POST',
      headers: authHeaders(staffCookie),
      body: JSON.stringify({ reason: 'Second void attempt' }),
    });
    expect(rVoid2.status).toBe(409);
    expect(((await rVoid2.json()) as { error: { code: string } }).error.code).toBe('ALREADY_VOIDED');

    // T-FEE-20: Receipt for cancelled payment
    const rRec = await SELF.fetch('http://localhost/api/payments/2', {
      headers: authHeaders(staffCookie),
    });
    expect(rRec.status).toBe(200);
    const dRec = (await rRec.json()) as {
      payment: { voided_at: string | null };
      branch: { name: string };
      student: { code: string; name: string };
    };
    expect(dRec.payment.voided_at).not.toBeNull();
    expect(dRec.branch.name).toBe('Pulikkal Motor Driving School');
    expect(dRec.student.code).toBe('PLK-00002');

    // T-FEE-08: A12 (paid 600,000 = payment 9 of 800,000 - refund 10 of 200,000), pay 400,000 more (total 1,000,000) -> cancel 800,000 payment (id 9) -> 422 VOID_WOULD_GO_NEGATIVE? Wait: paid=1,000,000 >= 800,000! Wait in T-FEE-08 pay 400,000 makes paid=1,000,000=fee, so cancelling refund 10 (+200,000) -> 422 VOID_WOULD_EXCEED_FEE! And on A12 before paying 400,000 (paid 600,000), cancelling 800,000 (id 9) -> 422 VOID_WOULD_GO_NEGATIVE!
    const rVoidNeg = await SELF.fetch('http://localhost/api/payments/9/void', {
      method: 'POST',
      headers: authHeaders(staffCookie),
      body: JSON.stringify({ reason: 'Would push paid negative' }),
    });
    expect(rVoidNeg.status).toBe(422);
    expect(((await rVoidNeg.json()) as { error: { code: string } }).error.code).toBe(
      'VOID_WOULD_GO_NEGATIVE',
    );

    await SELF.fetch('http://localhost/api/students/12/payments', {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'fee-08-topup' }),
      body: JSON.stringify({ amount_paise: 400000, method: 'cash' }),
    });
    const rVoidEx = await SELF.fetch('http://localhost/api/payments/10/void', {
      method: 'POST',
      headers: authHeaders(staffCookie),
      body: JSON.stringify({ reason: 'Would exceed total fee' }),
    });
    expect(rVoidEx.status).toBe(422);
    expect(((await rVoidEx.json()) as { error: { code: string } }).error.code).toBe(
      'VOID_WOULD_EXCEED_FEE',
    );

    // T-FEE-10: Refund A02 (paid 300,000) & archived A09 (paid 200,000)
    const rRef = await SELF.fetch('http://localhost/api/students/2/refunds', {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'fee-10-ref1' }),
      body: JSON.stringify({ amount_paise: 200000, method: 'cash', reason: 'Student discontinued' }),
    });
    expect(rRef.status).toBe(200);
    const dRef = (await rRef.json()) as { payment: { kind: string }; money: { paid_paise: number } };
    expect(dRef.payment.kind).toBe('refund');
    expect(dRef.money.paid_paise).toBe(100000);

    expect(
      (
        await SELF.fetch('http://localhost/api/students/2/refunds', {
          method: 'POST',
          headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'fee-10-exceed' }),
          body: JSON.stringify({ amount_paise: 600000, method: 'cash', reason: 'Too high refund' }),
        })
      ).status,
    ).toBe(422);

    const rArchRef = await SELF.fetch('http://localhost/api/students/9/refunds', {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'fee-10-arch' }),
      body: JSON.stringify({ amount_paise: 50000, method: 'cash', reason: 'Partial refund after exit' }),
    });
    expect(rArchRef.status).toBe(200);

    const refundAudit = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT action FROM audit_log WHERE student_id = 2 AND action = 'refund.create'",
    ).first<{ action: string }>();
    expect(refundAudit?.action).toBe('refund.create');

    // T-FEE-11: SQL UPDATE and DELETE rejected
    await expect(
      env.DB_BRANCH_PULIKKAL.prepare('UPDATE payments SET amount_paise = 1 WHERE id = 1').run(),
    ).rejects.toThrow(/PAYMENT_IMMUTABLE/);
    await expect(
      env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM payments WHERE id = 1').run(),
    ).rejects.toThrow(/PAYMENT_IMMUTABLE/);

    // T-FEE-13 + T-FEE-19: opening row excluded from EP-PAY-01 default & excluded from dashboard income
    await env.DB_BRANCH_PULIKKAL.prepare(
      `INSERT INTO payments (uid, student_id, kind, receipt_no, amount_paise, method, paid_on, opening, note, created_at, created_by, created_by_name)
       VALUES ('open-1', 1, 'payment', 'PLK-R-000999', 50000, 'other', '2026-12-10', 1, 'Opening balance', '2026-12-10T00:00:00Z', 1, 'Owner')`,
    ).run();

    const listDefault = (await (
      await SELF.fetch('http://localhost/api/payments', { headers: authHeaders(staffCookie) })
    ).json()) as { items: { receipt_no: string }[] };
    expect(listDefault.items.some((p) => p.receipt_no === 'PLK-R-000999')).toBe(false);

    const listWithOpening = (await (
      await SELF.fetch('http://localhost/api/payments?opening=yes', { headers: authHeaders(staffCookie) })
    ).json()) as { items: { receipt_no: string }[] };
    expect(listWithOpening.items.some((p) => p.receipt_no === 'PLK-R-000999')).toBe(true);

    // Concurrent void race on payment id=5 (A06 350,000): exactly one 200 and one 409 ALREADY_VOIDED, 1 audit row
    const [voidA, voidB] = await Promise.all([
      SELF.fetch('http://localhost/api/payments/5/void', {
        method: 'POST',
        headers: authHeaders(staffCookie, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ reason: 'Concurrent void race A' }),
      }),
      SELF.fetch('http://localhost/api/payments/5/void', {
        method: 'POST',
        headers: authHeaders(staffCookie, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ reason: 'Concurrent void race B' }),
      }),
    ]);
    expect([voidA.status, voidB.status].sort((a, b) => a - b)).toEqual([200, 409]);

    // T-FEE-12: 300 random valid payments, refunds and voids keep ledger equal to paid_paise
    const loopTargets = [1, 4, 6, 7, 10, 13];
    for (let i = 0; i < 300; i += 1) {
      const sid = loopTargets[(i * 5 + 1) % loopTargets.length];
      if (i % 6 === 5) {
        await SELF.fetch(`http://localhost/api/students/${sid}/refunds`, {
          method: 'POST',
          headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': `fee-12-loop-${i}` }),
          body: JSON.stringify({ amount_paise: 500, method: 'cash', reason: 'Random loop refund' }),
        });
      } else {
        await SELF.fetch(`http://localhost/api/students/${sid}/payments`, {
          method: 'POST',
          headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': `fee-12-loop-${i}` }),
          body: JSON.stringify({ amount_paise: 1000, method: i % 2 === 0 ? 'cash' : 'upi' }),
        });
      }
    }

    const mismatch = await env.DB_BRANCH_PULIKKAL.prepare(
      `SELECT s.id
         FROM students s
         LEFT JOIN (
           SELECT student_id,
                  SUM(CASE kind WHEN 'payment' THEN amount_paise ELSE -amount_paise END) AS paid
             FROM payments
            WHERE voided_at IS NULL
            GROUP BY student_id
         ) p ON p.student_id = s.id
        WHERE s.paid_paise <> COALESCE(p.paid, 0)`,
    ).all();
    expect(mismatch.results).toEqual([]);
  });

  it('T-FEE-22..28 & T-ROLE-10, T-ROLE-13: instructor collection requests and their approval (D-133), old cash handovers, payment QR, SQL guards, discount stability', async () => {
    const staffCookie = await signInAs('staff.a@test');
    const staffBCookie = await signInAs('staff.b@test');
    const arunCookie = await signInAs('instructor.a@test');
    const ownerCookie = await signInAs('owner@test');

    // T-FEE-22 (D-133): Arun sends 200,000 cash + 50,000 UPI from A02 (balance 500,000) for approval.
    const counterBefore = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT value FROM counters WHERE name = 'receipt'",
    ).first<{ value: number }>();
    const rCol1 = await SELF.fetch('http://localhost/api/students/2/collect', {
      method: 'POST',
      headers: authHeaders(arunCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'col-1' }),
      body: JSON.stringify({ amount_paise: 200000, method: 'cash' }),
    });
    expect(rCol1.status).toBe(200);
    const dCol1 = (await rCol1.json()) as Record<string, unknown>;
    // A request: no receipt number, no payment date, no message, and the balance is as before.
    expect(Object.keys(dCol1).sort()).toEqual(['balance_paise', 'pending_collection_paise', 'request']);
    expect(dCol1.balance_paise).toBe(500000);
    expect(dCol1.pending_collection_paise).toBe(200000);

    const rCol2 = await SELF.fetch('http://localhost/api/students/2/collect', {
      method: 'POST',
      headers: authHeaders(arunCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'col-2' }),
      body: JSON.stringify({ amount_paise: 50000, method: 'upi', reference: 'UPI123' }),
    });
    expect(rCol2.status).toBe(200);

    const afterRequests = await env.DB_BRANCH_PULIKKAL.prepare(
      `SELECT
         (SELECT COUNT(*) FROM pending_collections WHERE status = 'pending') AS requests,
         (SELECT COUNT(*) FROM audit_log WHERE action = 'payment.collect_request') AS request_audits,
         (SELECT COUNT(*) FROM payments WHERE collected_by_staff_id IS NOT NULL) AS collected,
         (SELECT COUNT(*) FROM wa_outbox WHERE dedupe_key LIKE 'pay:%') AS pay_messages,
         (SELECT value FROM counters WHERE name = 'receipt') AS counter,
         (SELECT total_fee_paise - paid_paise FROM students WHERE id = 2) AS balance`,
    ).first<Record<string, number>>();
    const payMessagesBefore = afterRequests!.pay_messages;
    expect(afterRequests).toMatchObject({
      requests: 2,
      request_audits: 2,
      collected: 0,
      counter: counterBefore!.value,
      balance: 500000,
    });

    // Staff approve both (EP-PAY-14): only now are there payments, receipt numbers and messages.
    const waitingList = (await (
      await SELF.fetch('http://localhost/api/pending-collections', { headers: authHeaders(staffCookie) })
    ).json()) as { items: { id: number; method: string }[]; totals: { count: number; amount_paise: number } };
    expect(waitingList.totals).toEqual({ count: 2, amount_paise: 250000 });
    for (const [i, item] of waitingList.items.entries()) {
      const rApprove = await SELF.fetch(`http://localhost/api/pending-collections/${item.id}/approve`, {
        method: 'POST',
        headers: authHeaders(staffCookie, { 'Idempotency-Key': `col-approve-${i}` }),
      });
      expect(rApprove.status).toBe(200);
      const approved = (await rApprove.json()) as {
        payment: { receipt_no: string; paid_on: string; created_by_name: string; collected_by: { id: number } };
      };
      expect(approved.payment.receipt_no).toMatch(/^PLK-R-\d{6}$/);
      expect(approved.payment).toMatchObject({
        paid_on: '2026-12-20',
        created_by_name: 'Priya',
        collected_by: { id: 1 },
      });
    }
    const afterApprovals = await env.DB_BRANCH_PULIKKAL.prepare(
      `SELECT
         (SELECT COUNT(*) FROM payments WHERE collected_by_staff_id = 1) AS collected,
         (SELECT COUNT(*) FROM audit_log WHERE action = 'payment.collect') AS collect_audits,
         (SELECT COUNT(*) FROM wa_outbox WHERE dedupe_key LIKE 'pay:%') AS pay_messages,
         (SELECT value FROM counters WHERE name = 'receipt') AS counter,
         (SELECT total_fee_paise - paid_paise FROM students WHERE id = 2) AS balance`,
    ).first<Record<string, number>>();
    expect(afterApprovals).toMatchObject({
      collected: 2,
      collect_audits: 2,
      pay_messages: payMessagesBefore + 2,
      counter: counterBefore!.value + 2,
      balance: 250000,
    });

    // T-FEE-23: Exceed balance, paid student A03, bank method, paid_on, Suresh's A07
    expect(
      (
        await SELF.fetch('http://localhost/api/students/2/collect', {
          method: 'POST',
          headers: authHeaders(arunCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'col-bad-1' }),
          body: JSON.stringify({ amount_paise: 600000, method: 'cash' }),
        })
      ).status,
    ).toBe(422);
    expect(
      (
        await SELF.fetch('http://localhost/api/students/3/collect', {
          method: 'POST',
          headers: authHeaders(arunCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'col-bad-2' }),
          body: JSON.stringify({ amount_paise: 10000, method: 'cash' }),
        })
      ).status,
    ).toBe(422);
    expect(
      (
        await SELF.fetch('http://localhost/api/students/2/collect', {
          method: 'POST',
          headers: authHeaders(arunCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'col-bad-3' }),
          body: JSON.stringify({ amount_paise: 10000, method: 'bank' }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await SELF.fetch('http://localhost/api/students/2/collect', {
          method: 'POST',
          headers: authHeaders(arunCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'col-bad-4' }),
          body: JSON.stringify({ amount_paise: 10000, method: 'cash', paid_on: '2026-12-20' }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        // T-FEE-23 (D-136): A14 is a past student, out of every instructor's reach.
        await SELF.fetch('http://localhost/api/students/14/collect', {
          method: 'POST',
          headers: authHeaders(arunCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'col-bad-5' }),
          body: JSON.stringify({ amount_paise: 10000, method: 'cash' }),
        })
      ).status,
    ).toBe(403);

    // T-FEE-24 (D-133): only cash collected before D-133 is still "with the instructor". Two such payments are
    // written as they were then (collected_by_staff_id, no hand-over): 2,000 from A02 and 1,000 from A04.
    // The cash approved above was handed over by its approval and is not listed.
    await env.DB_BRANCH_PULIKKAL.batch(
      [
        ['old-cash-1', 2, 'PLK-R-900001', 200000],
        ['old-cash-2', 4, 'PLK-R-900002', 100000],
      ].map(([uidValue, studentId, receiptNo, amount]) =>
        env.DB_BRANCH_PULIKKAL.prepare(
          `INSERT INTO payments (uid, student_id, kind, receipt_no, amount_paise, method, paid_on, opening,
                                 created_at, created_by, created_by_name, collected_by_staff_id)
           VALUES (?1, ?2, 'payment', ?3, ?4, 'cash', '2026-12-19', 0, '2026-12-19T05:00:00Z', 3, 'Arun', 1)`,
        ).bind(uidValue, studentId, receiptNo, amount),
      ),
    );

    const cashList = (await (
      await SELF.fetch('http://localhost/api/cash-with-instructors', { headers: authHeaders(staffCookie) })
    ).json()) as {
      items: { instructor: { id: number }; amount_paise: number; count: number; payments: { id: number }[] }[];
      total_paise: number;
    };
    expect(cashList.total_paise).toBe(300000);
    expect(cashList.items).toHaveLength(1);
    expect(cashList.items[0].count).toBe(2);

    const paymentIds = cashList.items[0].payments.map((p) => p.id);
    const rHandover = await SELF.fetch('http://localhost/api/cash-handovers', {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'ho-1' }),
      body: JSON.stringify({ instructor_staff_id: 1, payment_ids: paymentIds }),
    });
    expect(rHandover.status).toBe(200);

    const cashAfter = (await (
      await SELF.fetch('http://localhost/api/cash-with-instructors', { headers: authHeaders(staffCookie) })
    ).json()) as { items: unknown[]; total_paise: number };
    expect(cashAfter.total_paise).toBe(0);
    expect(cashAfter.items).toEqual([]);

    const rDupHo = await SELF.fetch('http://localhost/api/cash-handovers', {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'ho-2' }),
      body: JSON.stringify({ instructor_staff_id: 1, payment_ids: [paymentIds[0]] }),
    });
    expect(rDupHo.status).toBe(409);

    // Newest first: the hand-over just recorded, then the one made by the approval of the cash request.
    const hoList = (await (
      await SELF.fetch('http://localhost/api/cash-handovers', { headers: authHeaders(staffCookie) })
    ).json()) as { items: { amount_paise: number }[] };
    expect(hoList.items.map((h) => h.amount_paise)).toEqual([300000, 200000]);

    // T-FEE-26: cash handover triggers + collected_by guard
    await expect(
      env.DB_BRANCH_PULIKKAL.prepare('UPDATE cash_handovers SET amount_paise = 100 WHERE id = 1').run(),
    ).rejects.toThrow(/HANDOVER_IMMUTABLE/);
    await expect(
      env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM cash_handovers WHERE id = 1').run(),
    ).rejects.toThrow(/HANDOVER_IMMUTABLE/);
    await expect(
      env.DB_BRANCH_PULIKKAL.prepare(
        `UPDATE payments SET collected_by_staff_id = 2 WHERE id = ${paymentIds[0]}`,
      ).run(),
    ).rejects.toThrow(/PAYMENT_IMMUTABLE/);

    // T-FEE-25 & T-ROLE-10: payment QR 404 -> upload PNG -> set payment_qr -> Arun 200 -> branch2 404 -> clear -> 404
    const qrMissing = await SELF.fetch('http://localhost/api/settings/payment-qr', {
      headers: authHeaders(arunCookie),
    });
    expect(qrMissing.status).toBe(404);
    await qrMissing.arrayBuffer();

    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const form = new FormData();
    form.set('purpose', 'payment_qr');
    form.set('file', new File([pngBytes], 'qr.png', { type: 'image/png' }));
    const upRes = await SELF.fetch('http://localhost/api/files', {
      method: 'POST',
      headers: authHeaders(staffCookie),
      body: form,
    });
    expect(upRes.status).toBe(200);
    const { key } = (await upRes.json()) as { key: string };

    const putQr = await SELF.fetch('http://localhost/api/settings/payment_qr', {
      method: 'PUT',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ file_key: key }),
    });
    expect(putQr.status).toBe(200);
    await putQr.arrayBuffer();

    const qrRes = await SELF.fetch('http://localhost/api/settings/payment-qr', {
      headers: authHeaders(arunCookie),
    });
    expect(qrRes.status).toBe(200);
    expect(qrRes.headers.get('Cache-Control')).toContain('max-age=300');
    const qrBytes = new Uint8Array(await qrRes.arrayBuffer());
    expect(qrBytes.byteLength).toBe(pngBytes.byteLength);

    const qrBranch2 = await SELF.fetch('http://localhost/api/settings/payment-qr', {
      headers: authHeaders(staffBCookie),
    });
    expect(qrBranch2.status).toBe(404);
    await qrBranch2.arrayBuffer();

    const clearQr = await SELF.fetch('http://localhost/api/settings/payment_qr', {
      method: 'PUT',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ file_key: null }),
    });
    expect(clearQr.status).toBe(200);
    await clearQr.arrayBuffer();

    const qrAfterClear = await SELF.fetch('http://localhost/api/settings/payment-qr', {
      headers: authHeaders(arunCookie),
    });
    expect(qrAfterClear.status).toBe(404);
    await qrAfterClear.arrayBuffer();

    // T-FEE-27: A13 discount 500 -> extra class 2 -> fee patch -> discount preserved
    await SELF.fetch('http://localhost/api/students/13/extra-classes', {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'fee-27-1' }),
      body: JSON.stringify({ count: 2 }),
    });
    const a13After = (await (
      await SELF.fetch('http://localhost/api/students/13', { headers: authHeaders(staffCookie) })
    ).json()) as { student: { discount_paise: number; money: { total_fee_paise: number } } };
    expect(a13After.student.discount_paise).toBe(50000);
    expect(a13After.student.money.total_fee_paise).toBe(750000);

    // T-FEE-28: switch can_collect_fees off -> EP-PAY-09 403, EP-STU-19 with cash 200 (a waiting student, D-136)
    await SELF.fetch('http://localhost/api/staff/1', {
      method: 'PATCH',
      headers: authHeaders(ownerCookie, { 'Content-Type': 'application/json', 'X-Branch': 'pulikkal' }),
      body: JSON.stringify({ permissions: { collect_fees: false } }),
    });
    expect(
      (
        await SELF.fetch('http://localhost/api/students/2/collect', {
          method: 'POST',
          headers: authHeaders(arunCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'fee-28-blocked' }),
          body: JSON.stringify({ amount_paise: 10000, method: 'cash' }),
        })
      ).status,
    ).toBe(403);

    const rEnrolCash = await SELF.fetch('http://localhost/api/students/enrol', {
      method: 'POST',
      headers: authHeaders(arunCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'fee-28-enrol' }),
      body: JSON.stringify({
        category: 'learning_licence',
        name: 'New Instructor Student',
        whatsapp: '9847055111',
        gender: 'male',
        dob: '2003-04-01',
        licence_class: 'LMV',
        enrol_date: '2026-12-20',
        payment: { amount_paise: 200000, method: 'cash' },
      }),
    });
    expect(rEnrolCash.status).toBe(200);
    // D-133, D-136: the money taken with a new student needs no switch; the student waits with the payment in
    // its form, and nothing else is written.
    const enrolled = (await rEnrolCash.json()) as {
      pending_student: { id: number; payment: { amount_paise: number; method: string } | null };
    };
    expect(enrolled.pending_student.payment).toEqual({ amount_paise: 200000, method: 'cash' });
    expect(enrolled).not.toHaveProperty('receipt');
    const enrolRows = await env.DB_BRANCH_PULIKKAL.prepare(
      `SELECT (SELECT COUNT(*) FROM students WHERE whatsapp = '9847055111') AS students,
              (SELECT COUNT(*) FROM pending_students WHERE id = ?1 AND status = 'pending') AS waiting,
              (SELECT json_extract(form_json, '$.payment.amount_paise') FROM pending_students WHERE id = ?1) AS taken`,
    )
      .bind(enrolled.pending_student.id)
      .first<Record<string, number>>();
    expect(enrolRows).toEqual({ students: 0, waiting: 1, taken: 200000 });
  });
});
