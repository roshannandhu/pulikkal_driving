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

    // Instructor trying another instructor's student A07 -> 403 FORBIDDEN
    const otherInst = await handle({
      method: 'POST',
      path: '/api/students/7/classes',
      query: {},
      headers: { Authorization: 'Bearer mock.instructor.a@test', 'X-Branch': 'pulikkal' },
      body: { action: 'complete' },
    });
    expect(otherInst.status).toBe(403);
  });
});
