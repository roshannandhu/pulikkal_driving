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

const call = (method: string, path: string, body?: unknown, who = 'staff.a@test') =>
  handle({
    method,
    path,
    query: {},
    headers: { Authorization: `Bearer mock.${who}`, 'X-Branch': 'pulikkal' },
    ...(body !== undefined ? { body } : {}),
  });

type Progress = {
  total_classes: number;
  completed_classes: number;
  ground_total: number;
  ground_completed: number;
};

describe('road and ground classes in the mock (T-MOCK-15, rule 20, D-147)', () => {
  it('keeps the ground part of the totals and of the classes done', async () => {
    // A02: 12 of 25, all road.
    const start = (await call('GET', '/api/students/2/classes')).body as { progress: Progress };
    expect(start.progress).toMatchObject({
      total_classes: 25,
      completed_classes: 12,
      ground_total: 0,
      ground_completed: 0,
    });

    const edit = await call('PATCH', '/api/students/2', {
      total_classes: 30,
      ground_total: 5,
      classes_change_reason: 'Adds the H and 8 classes',
    });
    expect(edit.status).toBe(200);

    const ground = await call('POST', '/api/students/2/classes', {
      action: 'complete',
      class_type: 'ground',
    });
    expect(ground.status).toBe(200);
    const g = ground.body as { entry: { class_type: string }; progress: Progress };
    expect(g.entry.class_type).toBe('ground');
    expect(g.progress).toMatchObject({
      total_classes: 30,
      completed_classes: 13,
      ground_total: 5,
      ground_completed: 1,
    });

    const road = (
      await call('POST', '/api/students/2/classes', {
        action: 'complete',
        class_date: '2026-12-19',
      })
    ).body as { entry: { class_type: string }; progress: Progress };
    expect(road.entry.class_type).toBe('road');
    expect(road.progress).toMatchObject({ completed_classes: 14, ground_completed: 1 });

    const extra = (
      await call('POST', '/api/students/2/extra-classes', { count: 2, class_type: 'ground' })
    ).body as { progress: Progress };
    expect(extra.progress).toMatchObject({ total_classes: 32, ground_total: 7 });
    const extraRoad = (await call('POST', '/api/students/2/extra-classes', { count: 1 })).body as {
      progress: Progress;
    };
    expect(extraRoad.progress).toMatchObject({ total_classes: 33, ground_total: 7 });
  });

  it('holds road and ground defaults in the settings, and a new student starts from them', async () => {
    const saved = await call('PUT', '/api/settings/class_defaults', {
      road_classes: 20,
      ground_classes: 6,
      hours_per_class: 4,
    });
    expect(saved.status).toBe(200);
    const settings = (await call('GET', '/api/settings')).body as {
      class_defaults: { road_classes: number; ground_classes: number };
    };
    expect(settings.class_defaults).toMatchObject({ road_classes: 20, ground_classes: 6 });

    const created = await call('POST', '/api/students', {
      category: 'learning_licence',
      name: 'Road Ground',
      whatsapp: '9847012399',
      gender: 'male',
      dob: '2004-05-14',
      licence_class: 'LMV',
      enrol_date: '2026-12-20',
    });
    expect(created.status).toBe(200);
    expect((created.body as { student: { classes: Progress } }).student.classes).toMatchObject({
      total_classes: 26,
      ground_total: 6,
      completed_classes: 0,
    });
  });
});

describe('staff pause and disconnect in the mock (T-MOCK-16, rule 21, D-148)', () => {
  it('pauses, resumes and disconnects the branch number', async () => {
    const paused = await call('POST', '/api/wa/pause', { paused: true });
    expect(paused.status).toBe(200);
    expect(
      (paused.body as { sender: { paused: boolean; paused_reason: string | null } }).sender,
    ).toMatchObject({
      paused: true,
      paused_reason: 'manual',
    });

    const resumed = (await call('POST', '/api/wa/pause', { paused: false })).body as {
      sender: { paused: boolean; paused_reason: string | null };
    };
    expect(resumed.sender).toMatchObject({ paused: false, paused_reason: null });

    const out = await call('POST', '/api/wa/logout');
    expect(out.status).toBe(200);
    const status = (await call('GET', '/api/wa/status')).body as {
      sender: { status: string; desired: string };
    };
    expect(status.sender).toMatchObject({ status: 'unlinked', desired: 'idle' });
  });

  it('refuses an instructor, and a branch with no number', async () => {
    expect(
      (await call('POST', '/api/wa/pause', { paused: true }, 'instructor.a@test')).status,
    ).toBe(403);
    const noSender = await handle({
      method: 'POST',
      path: '/api/wa/logout',
      query: {},
      headers: { Authorization: 'Bearer mock.owner@test', 'X-Branch': 'branch2' },
    });
    expect((noSender.body as { error: { code: string } }).error.code).toBe('WA_NO_SENDER');
  });
});

describe('staff records of logins in the mock (T-MOCK-17, rule 22, D-149)', () => {
  it('makes a staff record with an office-staff login, on the salary list, and links a picked one', async () => {
    const owner = (method: string, path: string, body?: unknown, branch?: string) =>
      handle({
        method,
        path,
        query: {},
        headers: {
          Authorization: 'Bearer mock.owner@test',
          ...(branch ? { 'X-Branch': branch } : {}),
        },
        ...(body !== undefined ? { body } : {}),
      });
    const made = await owner('POST', '/api/admin/users', {
      email: 'anjali@test',
      name: 'Anjali',
      role: 'staff',
      branch_id: 1,
      phone: '9847055501',
      monthly_salary_paise: 1500000,
    });
    expect(made.status).toBe(200);
    const user = made.body as { id: number; staff_id: number };
    expect(user.staff_id).toEqual(expect.any(Number));

    const staffList = (await owner('GET', '/api/staff', undefined, 'pulikkal')).body as {
      items: { id: number; name: string; designation: string; user_id: number | null }[];
    };
    expect(staffList.items.find((s) => s.id === user.staff_id)).toMatchObject({
      name: 'Anjali',
      designation: 'Office staff',
      user_id: user.id,
    });

    const salary = (await owner('GET', '/api/salary', undefined, 'pulikkal')).body as {
      items: { staff: { id: number } }[];
    };
    expect(salary.items.some((i) => i.staff.id === user.staff_id)).toBe(true);

    const free = staffList.items.find((s) => s.user_id === null && s.id !== user.staff_id)!;
    const picked = await owner('POST', '/api/admin/users', {
      email: 'picked@test',
      name: free.name,
      role: 'staff',
      branch_id: 1,
      staff_id: free.id,
    });
    expect((picked.body as { staff_id: number }).staff_id).toBe(free.id);
  });
});

describe('retest and reissue prices in the mock (T-MOCK-18, rule 23, D-150)', () => {
  it('keeps the stored prices when a licence class is saved without them', async () => {
    type Item = { code: string; retest_fee_paise?: number; reissue_fee_paise?: number } & Record<string, unknown>;
    const read = async () =>
      ((await call('GET', '/api/settings')).body as { licence_classes: Item[] }).licence_classes;
    const classes = await read();
    const priced = classes.map((c) =>
      c.code === 'LMV' ? { ...c, retest_fee_paise: 75000, reissue_fee_paise: 65000 } : c,
    );
    expect((await call('PUT', '/api/settings/licence_classes', priced)).status).toBe(200);

    const bare = priced.map(({ retest_fee_paise: _r, reissue_fee_paise: _s, ...rest }) => rest);
    expect((await call('PUT', '/api/settings/licence_classes', bare)).status).toBe(200);
    expect((await read()).find((c) => c.code === 'LMV')).toMatchObject({
      retest_fee_paise: 75000,
      reissue_fee_paise: 65000,
    });
  });
});
