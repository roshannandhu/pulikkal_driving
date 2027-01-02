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

describe('mock class routes (F09-S03)', () => {
  it('T-MOCK-01 answers EP-CLS-01 and EP-CLS-02 cleanly across seed, demo, and empty', async () => {
    for (const dataset of ['seed', 'demo'] as const) {
      controls.set({ data: dataset, speed: 'instant', offline: false, failNext: null });
      const res = await handle({
        method: 'GET',
        path: '/api/students/2/classes',
        query: {},
        headers: { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' },
      });
      expect(res.status).toBe(200);
      expect((res.body as { progress: { completed_classes: number } }).progress.completed_classes).toBe(12);
    }

    controls.set({ data: 'empty', speed: 'instant', offline: false, failNext: null });
    const emptyRes = await handle({
      method: 'GET',
      path: '/api/students/2/classes',
      query: {},
      headers: { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' },
    });
    expect(emptyRes.status).toBe(404);
  });

  it('derives A02 completed_classes from classLog, completes A03 on next +1, and blocks instructor correct', async () => {
    // A02 starts at 12 via EP-STU-03
    const before = await handle({
      method: 'GET',
      path: '/api/students/2',
      query: {},
      headers: { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' },
    });
    expect(
      (before.body as { student: { classes: { completed_classes: number } } }).student.classes
        .completed_classes,
    ).toBe(12);

    // +1 class on A02 -> 13
    const plusOne = await handle({
      method: 'POST',
      path: '/api/students/2/classes',
      query: {},
      headers: { Authorization: 'Bearer mock.instructor.a@test', 'X-Branch': 'pulikkal' },
      body: { action: 'complete' },
    });
    expect(plusOne.status).toBe(200);
    expect((plusOne.body as { progress: { completed_classes: number } }).progress.completed_classes).toBe(13);
    expect((plusOne.body as { completed_course: boolean }).completed_course).toBe(false);

    // A03 starts at 24 -> next +1 returns completed_course: true
    const a03Complete = await handle({
      method: 'POST',
      path: '/api/students/3/classes',
      query: {},
      headers: { Authorization: 'Bearer mock.instructor.a@test', 'X-Branch': 'pulikkal' },
      body: { action: 'complete' },
    });
    expect(a03Complete.status).toBe(200);
    expect((a03Complete.body as { completed_course: boolean }).completed_course).toBe(true);
    expect((a03Complete.body as { progress: { class_status: string } }).progress.class_status).toBe(
      'completed',
    );

    // Instructor sending correct -> 403 FORBIDDEN
    const forbidden = await handle({
      method: 'POST',
      path: '/api/students/2/classes',
      query: {},
      headers: { Authorization: 'Bearer mock.instructor.a@test', 'X-Branch': 'pulikkal' },
      body: { action: 'correct', delta: -1, note: 'Should fail' },
    });
    expect(forbidden.status).toBe(403);
    expect((forbidden.body as { error: { code: string } }).error.code).toBe('FORBIDDEN');

    // D-136: any instructor reaches every current student. A07 (Suresh recorded) is saved in Arun's name.
    const otherInst = await handle({
      method: 'POST',
      path: '/api/students/7/classes',
      query: {},
      headers: { Authorization: 'Bearer mock.instructor.a@test', 'X-Branch': 'pulikkal' },
      body: { action: 'complete' },
    });
    expect(otherInst.status).toBe(200);
    expect((otherInst.body as { entry: { instructor: { name: string } | null } }).entry.instructor?.name).toBe('Arun');

    // A past student (A14) is out of reach: 403 FORBIDDEN.
    const past = await handle({
      method: 'POST',
      path: '/api/students/14/classes',
      query: {},
      headers: { Authorization: 'Bearer mock.instructor.a@test', 'X-Branch': 'pulikkal' },
      body: { action: 'complete' },
    });
    expect(past.status).toBe(403);
  });

  it('EP-CLS-03 adds extra classes and fee, queues extra_classes message, and forbids instructor fee override (D-073)', async () => {
    const staffHeaders = { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' };
    const instHeaders = { Authorization: 'Bearer mock.instructor.a@test', 'X-Branch': 'pulikkal' };

    // A04: LMV (extra class fee ₹500), 25/25, fee 9,500, paid 4,000, balance 5,500
    const res = await handle({
      method: 'POST',
      path: '/api/students/4/extra-classes',
      query: {},
      headers: staffHeaders,
      body: { count: 2 },
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      progress: {
        total_classes: 27,
        hours_per_class: 4,
        completed_classes: 25,
        ground_total: 0,
        ground_completed: 0,
        class_status: 'almost',
      },
      added_fee_paise: 100000,
      balance_paise: 650000,
      total_fee_paise: 1050000,
      message: 'queued',
    });

    const msgs = await handle({
      method: 'GET',
      path: '/api/students/4/messages',
      query: {},
      headers: staffHeaders,
    });
    expect((msgs.body as { items: { template_kind: string; body: string }[] }).items[0].template_kind).toBe(
      'extra_classes',
    );

    // Instructor cannot override fee_per_class_paise or touch another instructor's student A07
    const override = await handle({
      method: 'POST',
      path: '/api/students/4/extra-classes',
      query: {},
      headers: instHeaders,
      body: { count: 1, fee_per_class_paise: 0 },
    });
    expect(override.status).toBe(403);

    // D-136: A07 (Suresh recorded) is a current student, so Arun may add a class; A14 (past) may not.
    const otherInst = await handle({
      method: 'POST',
      path: '/api/students/7/extra-classes',
      query: {},
      headers: instHeaders,
      body: { count: 1 },
    });
    expect(otherInst.status).toBe(200);
    const pastStudent = await handle({
      method: 'POST',
      path: '/api/students/14/extra-classes',
      query: {},
      headers: instHeaders,
      body: { count: 1 },
    });
    expect(pastStudent.status).toBe(403);

    // StudentLite carries real balance_paise and extra_class_fee_paise
    const instList = await handle({
      method: 'GET',
      path: '/api/students',
      query: {},
      headers: instHeaders,
    });
    const a04Lite = (
      instList.body as { items: { id: number; balance_paise: number; extra_class_fee_paise: number }[] }
    ).items.find((s) => s.id === 4);
    expect(a04Lite?.balance_paise).toBe(650000);
    expect(a04Lite?.extra_class_fee_paise).toBe(50000);
  });

  it('EP-CLS-03 gives staff the fee after the extra classes and an instructor no total key (D-087)', async () => {
    const staffHeaders = { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' };
    const instHeaders = { Authorization: 'Bearer mock.instructor.a@test', 'X-Branch': 'pulikkal' };

    // A04: fee 950,000 paise plus two extra classes at 50,000 paise each = 1,050,000 paise
    const staff = await handle({
      method: 'POST',
      path: '/api/students/4/extra-classes',
      query: {},
      headers: staffHeaders,
      body: { count: 2 },
    });
    expect(staff.status).toBe(200);
    expect((staff.body as { total_fee_paise: number }).total_fee_paise).toBe(1050000);

    const stored = await handle({
      method: 'GET',
      path: '/api/students/4',
      query: {},
      headers: staffHeaders,
    });
    expect(
      (stored.body as { student: { money: { total_fee_paise: number } } }).student.money.total_fee_paise,
    ).toBe(1050000);

    // A02 belongs to instructor A: the answer has no total_fee_paise key at all
    const inst = await handle({
      method: 'POST',
      path: '/api/students/2/extra-classes',
      query: {},
      headers: instHeaders,
      body: { count: 1 },
    });
    expect(inst.status).toBe(200);
    expect('total_fee_paise' in (inst.body as object)).toBe(false);
  });
});
