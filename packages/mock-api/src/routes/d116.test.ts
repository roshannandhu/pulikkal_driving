import { beforeEach, describe, expect, it } from 'vitest';
import { controls } from '../controls';
import { handle } from '../handle';
import { getStore, setRememberedUserEmail, setStoreClock } from '../store';

// D-116: the three licence alerts on the staff dashboard (EP-DASH-03).
const STAFF = { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' };
type Alert = { code: string; count: number; link: string };

async function alerts(): Promise<Alert[]> {
  const res = await handle({ method: 'GET', path: '/api/alerts', query: {}, headers: STAFF });
  return (res.body as { items: Alert[] }).items;
}
const find = async (code: string) => (await alerts()).find((a) => a.code === code);

beforeEach(() => {
  setStoreClock(() => new Date('2026-12-20T04:30:00Z'));
  setRememberedUserEmail(null);
  controls.set({ data: 'seed', speed: 'instant', offline: false, failNext: null });
  controls.reset();
});

describe('licence alerts (D-116)', () => {
  it('counts failed and passed driving tests, and licences issued in the last 7 days', async () => {
    const students = getStore().branches.get('pulikkal')!.students.filter((s) => s.status === 'active');
    for (const s of students) s.stage = 'enrolled';
    expect(await find('TEST_FAILED')).toBeUndefined();
    expect(await find('TEST_PASSED')).toBeUndefined();
    expect(await find('LICENCE_ISSUED_RECENT')).toBeUndefined();

    const [a, b, c, d] = students;
    a!.stage = 'test_failed';
    b!.stage = 'test_passed';
    c!.stage = 'licence_issued';
    c!.licence_issued_on = '2026-12-18';
    d!.stage = 'licence_issued';
    d!.licence_issued_on = '2026-12-01';

    expect(await find('TEST_FAILED')).toMatchObject({ count: 1, link: '/b/pulikkal/students?stage=test_failed' });
    expect(await find('TEST_PASSED')).toMatchObject({ count: 1 });
    // The licence of 1 December is older than 7 days.
    expect(await find('LICENCE_ISSUED_RECENT')).toMatchObject({ count: 1, link: '/b/pulikkal/past-students' });

    // The alert clears when the office sets a new test date.
    a!.stage = 'test_scheduled';
    expect(await find('TEST_FAILED')).toBeUndefined();
  });
});
