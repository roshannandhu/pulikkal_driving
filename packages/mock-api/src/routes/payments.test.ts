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
});
