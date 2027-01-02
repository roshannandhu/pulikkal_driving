import { studentSchema } from '@pulikkal/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { controls } from '../controls';
import { handle } from '../handle';
import { getStore, setRememberedUserEmail, setStoreClock } from '../store';

const TEST_CLOCK = () => new Date('2026-12-20T04:30:00Z');

beforeEach(() => {
  setStoreClock(TEST_CLOCK);
  setRememberedUserEmail(null);
  controls.set({ data: 'seed', speed: 'instant', offline: false, failNext: null });
  controls.reset();
});

describe('F08-S04 seed data, EP-SET-01, EP-STF-01', () => {
  it('T-MOCK-01 returns valid settings and staff across seed, demo, and empty', async () => {
    for (const dataset of ['seed', 'demo', 'empty'] as const) {
      controls.set({ data: dataset, speed: 'instant', offline: false, failNext: null });

      const staffSettings = await handle({
        method: 'GET',
        path: '/api/settings',
        query: {},
        headers: { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' },
      });
      expect(staffSettings.status).toBe(200);
      expect(staffSettings.body).toHaveProperty('profile');
      expect(staffSettings.body).toHaveProperty('class_defaults');
      expect(staffSettings.body).toHaveProperty('licence_classes');
      expect(staffSettings.body).toHaveProperty('fee_reminder');
      // D-143: one default reminder, 1 day before at 18:00 (docs/03 section 3.1).
      expect(staffSettings.body).toMatchObject({
        safety_class: { reminders: [{ days_before: 1, time: '18:00' }] },
      });
      expect(staffSettings.body).toHaveProperty('welcome');
      expect(staffSettings.body).toHaveProperty('groups');

      const instSettings = await handle({
        method: 'GET',
        path: '/api/settings',
        query: {},
        headers: { Authorization: 'Bearer mock.instructor.a@test', 'X-Branch': 'pulikkal' },
      });
      expect(instSettings.status).toBe(200);
      // Arun may add students of every type (D-093), so he also gets the standard fees (D-094).
      expect(Object.keys(instSettings.body as object).sort()).toEqual([
        'class_defaults',
        'enrol_options',
        'payment_qr',
        'profile',
      ]);

      const staffList = await handle({
        method: 'GET',
        path: '/api/staff',
        query: { instructors: '1' },
        headers: { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' },
      });
      expect(staffList.status).toBe(200);
      const items = (staffList.body as { items: { name: string; monthly_salary_paise: number }[] }).items;
      // Ravi, the driver of D-109, is a staff row that is not an instructor.
      expect(items).toHaveLength(2);
      expect(items.find((s) => s.name === 'Arun')?.monthly_salary_paise).toBe(1800000);
      expect(items.find((s) => s.name === 'Suresh')?.monthly_salary_paise).toBe(1600000);

      const instStaff = await handle({
        method: 'GET',
        path: '/api/staff',
        query: {},
        headers: { Authorization: 'Bearer mock.instructor.a@test', 'X-Branch': 'pulikkal' },
      });
      expect(instStaff.status).toBe(403);
    }
  });

  it('seeds A01-A16 matching docs/13 section 2 for both branches and empty for empty dataset', () => {
    const store = getStore();
    const plk = store.branches.get('pulikkal')!;
    const br2 = store.branches.get('branch2')!;

    expect(plk.students).toHaveLength(16);
    expect(br2.students).toHaveLength(16);

    for (const s of [...plk.students, ...br2.students]) {
      expect(() => studentSchema.parse(s)).not.toThrow();
    }

    expect(plk.students[0].code).toBe('PLK-00001');
    expect(br2.students[0].code).toBe('PM2-00001');
    expect(br2.students[15].code).toBe('PM2-00016');

    // A02: fee 10,000, paid 5,000
    expect(plk.students[1].money.total_fee_paise).toBe(1000000);
    expect(plk.students[1].money.paid_paise).toBe(500000);
    expect(plk.students[1].money.balance_paise).toBe(500000);
    // A04: 25/25 classes
    expect(plk.students[3].classes?.completed_classes).toBe(25);
    expect(plk.students[3].classes?.total_classes).toBe(25);
    expect(plk.students[3].classes?.class_status).toBe('completed');
    // A09: archived
    expect(plk.students[8].status).toBe('archived');
    // A10: wa_blocked true
    expect(plk.students[9].wa_blocked).toBe(true);
    // A11: wa_invalid true
    expect(plk.students[10].wa_invalid).toBe(true);
    // Dates relative to TEST_CLOCK (2026-12-20 IST)
    expect(plk.students[4].test_date).toBe('2026-12-21'); // A05 today + 1
    expect(plk.students[2].test_date).toBe('2026-12-23'); // A03 today + 3
    expect(plk.students[3].test_date).toBe('2026-12-27'); // A04 today + 7

    controls.set({ data: 'empty' });
    const emptyPlk = getStore().branches.get('pulikkal')!;
    expect(emptyPlk.students).toHaveLength(0);
    // Arun, Suresh, and Ravi the driver, who has a login (D-109).
    expect(emptyPlk.staff).toHaveLength(3);
    expect(emptyPlk.settings.vehicles).toEqual([]);
    expect(emptyPlk.vehicleLogs).toEqual([]);
    expect(emptyPlk.jobs).toEqual([]);
    expect(emptyPlk.transactions).toEqual([]);
    expect(emptyPlk.settings.licence_classes).toHaveLength(5);
  });

  it('supports EP-SET-02 role checks and EP-STF-02..04 CRUD', async () => {
    const staffSaveDefaults = await handle({
      method: 'PUT',
      path: '/api/settings/class_defaults',
      query: {},
      headers: { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' },
      body: { road_classes: 30, ground_classes: 5, hours_per_class: 3 },
    });
    expect(staffSaveDefaults.status).toBe(200);
    expect((staffSaveDefaults.body as { road_classes: number }).road_classes).toBe(30);

    const staffSaveReminder = await handle({
      method: 'PUT',
      path: '/api/settings/fee_reminder',
      query: {},
      headers: { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' },
      body: { enabled: false, days_before: [3], send_time: '10:00' },
    });
    expect(staffSaveReminder.status).toBe(403);

    const created = await handle({
      method: 'POST',
      path: '/api/staff',
      query: {},
      headers: { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' },
      body: {
        name: 'Deepak',
        phone: '9847000999',
        designation: 'Office staff',
        is_instructor: false,
        monthly_salary_paise: 1500000,
      },
    });
    expect(created.status).toBe(200);
    const id = (created.body as { id: number }).id;

    const detail = await handle({
      method: 'GET',
      path: `/api/staff/${id}`,
      query: {},
      headers: { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' },
    });
    expect(detail.status).toBe(200);
    expect((detail.body as { login: unknown }).login).toBeNull();

    const updated = await handle({
      method: 'PATCH',
      path: `/api/staff/${id}`,
      query: {},
      headers: { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' },
      body: { designation: 'Senior staff' },
    });
    expect(updated.status).toBe(200);
    expect((updated.body as { designation: string }).designation).toBe('Senior staff');
  });

  it('EP-SET-03 returns 404 in seed, PNG blob in demo for pulikkal, and 404 in demo for branch2 (D-073)', async () => {
    const seedQr = await handle({
      method: 'GET',
      path: '/api/settings/payment-qr',
      query: {},
      headers: { Authorization: 'Bearer mock.instructor.a@test', 'X-Branch': 'pulikkal' },
    });
    expect(seedQr.status).toBe(404);

    controls.set({ data: 'demo', speed: 'instant', offline: false, failNext: null });
    const demoPlkQr = await handle({
      method: 'GET',
      path: '/api/settings/payment-qr',
      query: {},
      headers: { Authorization: 'Bearer mock.instructor.a@test', 'X-Branch': 'pulikkal' },
    });
    expect(demoPlkQr.status).toBe(200);
    expect((demoPlkQr.body as Blob).type).toBe('image/png');
    expect((demoPlkQr.body as Blob).size).toBeGreaterThan(0);

    const demoBr2Qr = await handle({
      method: 'GET',
      path: '/api/settings/payment-qr',
      query: {},
      headers: { Authorization: 'Bearer mock.staff.b@test', 'X-Branch': 'branch2' },
    });
    expect(demoBr2Qr.status).toBe(404);
  });
});
