import { beforeEach, describe, expect, it } from 'vitest';
import { controls } from '../controls';
import { handle } from '../handle';
import { setRememberedUserEmail, setStoreClock } from '../store';

const TEST_CLOCK = () => new Date('2026-12-20T04:30:00Z');

beforeEach(() => {
  setStoreClock(TEST_CLOCK);
  setRememberedUserEmail(null);
  controls.set({ data: 'seed', speed: 'instant', offline: false, failNext: null });
  controls.reset();
});

describe('mock payment and dues routes (F09-S04)', () => {
  it('T-MOCK-01 derives seed balances accurately (A02 balance ₹5,000, A12 paid ₹6,000)', async () => {
    const a02 = await handle({
      method: 'GET',
      path: '/api/students/2',
      query: {},
      headers: { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' },
    });
    expect((a02.body as { student: { money: { balance_paise: number } } }).student.money.balance_paise).toBe(
      500000,
    );

    const a12 = await handle({
      method: 'GET',
      path: '/api/students/12',
      query: {},
      headers: { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' },
    });
    expect((a12.body as { student: { money: { paid_paise: number } } }).student.money.paid_paise).toBe(600000);
  });

  it('updates student balance on new payment and restores it when cancelled (EP-PAY-02, EP-PAY-05)', async () => {
    const created = await handle({
      method: 'POST',
      path: '/api/students/2/payments',
      query: {},
      headers: { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' },
      body: { amount_paise: 100000, method: 'upi' },
    });
    expect(created.status).toBe(200);
    const body = created.body as {
      payment: { id: number; receipt_no: string };
      money: { balance_paise: number };
      message: string;
    };
    expect(body.payment.receipt_no).toMatch(/^PLK-R-\d{6}$/);
    expect(body.money.balance_paise).toBe(400000);
    expect(body.message).toBe('queued');

    // Receipt endpoint EP-PAY-04
    const receipt = await handle({
      method: 'GET',
      path: `/api/payments/${body.payment.id}`,
      query: {},
      headers: { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' },
    });
    expect(receipt.status).toBe(200);
    expect((receipt.body as { student: { code: string } }).student.code).toBe('PLK-00002');

    // Cancel payment EP-PAY-05 -> balance returns to 500000
    const voided = await handle({
      method: 'POST',
      path: `/api/payments/${body.payment.id}/void`,
      query: {},
      headers: { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' },
      body: { reason: 'Entered twice by mistake' },
    });
    expect(voided.status).toBe(200);
    expect((voided.body as { money: { balance_paise: number } }).money.balance_paise).toBe(500000);
  });

  it('orders dues nearest test first and excludes paid and archived students (EP-PAY-06)', async () => {
    const dues = await handle({
      method: 'GET',
      path: '/api/dues',
      query: {},
      headers: { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' },
    });
    expect(dues.status).toBe(200);
    const items = (dues.body as { items: { id: number; test_soon: boolean }[] }).items;
    const ids = items.map((x) => x.id);
    expect(ids.indexOf(5)).toBeLessThan(ids.indexOf(4)); // A05 (today+1) before A04 (today+7)
    expect(ids).not.toContain(3); // fully paid
    expect(ids).not.toContain(6); // fully paid
    expect(ids).not.toContain(9); // archived
    expect(items.find((x) => x.id === 5)?.test_soon).toBe(true);
  });

  it('returns empty list and zero totals on empty data set', async () => {
    controls.set({ data: 'empty', speed: 'instant', offline: false, failNext: null });
    const pay = await handle({
      method: 'GET',
      path: '/api/payments',
      query: {},
      headers: { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' },
    });
    expect(pay.status).toBe(200);
    expect((pay.body as { totals: { count: number } }).totals.count).toBe(0);
  });

  it('EP-PAY-09 to EP-PAY-12: instructor collect, cash with instructors, hand-over, and isolation (D-073)', async () => {
    const instHeaders = { Authorization: 'Bearer mock.instructor.a@test', 'X-Branch': 'pulikkal' };
    const staffHeaders = { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' };

    // A07 belongs to Suresh (staff_id 2) -> Arun gets 403
    const forbidden = await handle({
      method: 'POST',
      path: '/api/students/7/collect',
      query: {},
      headers: instHeaders,
      body: { amount_paise: 50000, method: 'cash' },
    });
    expect(forbidden.status).toBe(403);

    // Arun collects ₹2,000 cash from A02 (balance 5,000 -> 3,000)
    const cashCollect = await handle({
      method: 'POST',
      path: '/api/students/2/collect',
      query: {},
      headers: instHeaders,
      body: { amount_paise: 200000, method: 'cash' },
    });
    expect(cashCollect.status).toBe(200);
    const ccBody = cashCollect.body as {
      receipt_no: string;
      amount_paise: number;
      balance_paise: number;
      message: string;
    };
    expect(ccBody.amount_paise).toBe(200000);
    expect(ccBody.balance_paise).toBe(300000);
    expect(ccBody.message).toBe('queued');

    // UPI collection never shows in cash-with-instructors
    const upiCollect = await handle({
      method: 'POST',
      path: '/api/students/4/collect',
      query: {},
      headers: instHeaders,
      body: { amount_paise: 50000, method: 'upi', reference: 'UPI-TEST-1' },
    });
    expect(upiCollect.status).toBe(200);

    // EP-PAY-10 lists Arun with ₹2,000 and 1 receipt
    const cashList = await handle({
      method: 'GET',
      path: '/api/cash-with-instructors',
      query: {},
      headers: staffHeaders,
    });
    expect(cashList.status).toBe(200);
    const clBody = cashList.body as {
      items: { instructor: { id: number; name: string }; amount_paise: number; count: number; payments: { id: number }[] }[];
      total_paise: number;
    };
    expect(clBody.total_paise).toBe(200000);
    expect(clBody.items).toHaveLength(1);
    expect(clBody.items[0].instructor.name).toBe('Arun');
    expect(clBody.items[0].count).toBe(1);
    const cashPaymentId = clBody.items[0].payments[0].id;

    // EP-PAY-11 marks received and empties EP-PAY-10
    const handover = await handle({
      method: 'POST',
      path: '/api/cash-handovers',
      query: {},
      headers: staffHeaders,
      body: { instructor_staff_id: 1, payment_ids: [cashPaymentId], note: 'Received evening' },
    });
    expect(handover.status).toBe(200);
    const afterList = await handle({
      method: 'GET',
      path: '/api/cash-with-instructors',
      query: {},
      headers: staffHeaders,
    });
    expect((afterList.body as { items: unknown[]; total_paise: number }).items).toHaveLength(0);

    const handovers = await handle({
      method: 'GET',
      path: '/api/cash-handovers',
      query: { instructor_staff_id: '1' },
      headers: staffHeaders,
    });
    expect(handovers.status).toBe(200);
    expect((handovers.body as { items: { amount_paise: number }[] }).items[0].amount_paise).toBe(200000);

    // Instructor cannot call EP-PAY-10, 11, 12
    for (const req of [
      { method: 'GET', path: '/api/cash-with-instructors' },
      { method: 'POST', path: '/api/cash-handovers', body: { instructor_staff_id: 1, payment_ids: [cashPaymentId] } },
      { method: 'GET', path: '/api/cash-handovers' },
    ]) {
      const r = await handle({ ...req, query: {}, headers: instHeaders });
      expect(r.status).toBe(403);
    }

    // EP-PAY-01 collected_by_staff_id filter returns both Arun collections
    const byCollector = await handle({
      method: 'GET',
      path: '/api/payments',
      query: { collected_by_staff_id: '1' },
      headers: staffHeaders,
    });
    expect(byCollector.status).toBe(200);
    expect((byCollector.body as { items: { handed_over_on: string | null; method: string }[] }).items).toHaveLength(2);
    const cashRow = (byCollector.body as { items: { handed_over_on: string | null; method: string }[] }).items.find(
      (p) => p.method === 'cash',
    );
    expect(cashRow?.handed_over_on).toBe('2026-12-20');
  });
});
