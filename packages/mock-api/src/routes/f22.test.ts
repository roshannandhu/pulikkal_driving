import { beforeEach, describe, expect, it } from 'vitest';
import { studentListRowSchema, studentLiteSchema, studentRowSchema } from '@pulikkal/shared';
import { controls } from '../controls';
import { handle } from '../handle';
import { getStore, setRememberedUserEmail, setStoreClock } from '../store';

// Stage F22 (D-105 to D-107): the date of birth and the application number, the learner's test date,
// the two test lists, the test reminder setting and the two reminder templates, on the mock API.

// 2026-12-20 10:00 IST.
const TEST_CLOCK = () => new Date('2026-12-20T04:30:00Z');

function headers(email: string, branch = 'pulikkal') {
  return { Authorization: `Bearer mock.${email}`, 'X-Branch': branch };
}
const STAFF = headers('staff.a@test');
const OWNER = headers('owner@test');
const ARUN = headers('instructor.a@test');

async function call(
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  path: string,
  options: { body?: unknown; query?: Record<string, string>; as?: Record<string, string> } = {},
) {
  return handle({
    method,
    path,
    query: options.query ?? {},
    headers: options.as ?? STAFF,
    body: options.body,
  });
}

type Full = {
  id: number;
  name: string;
  dob: string | null;
  licence_app_no: string | null;
  stage: string;
  learners_test_date: string | null;
  learners_passed_on: string | null;
  test_date: string | null;
  group: { id: number; name: string } | null;
};
type Skipped = { student: { id: number }; reason: string }[];
type ErrorBody = { error: { code: string; fields?: Record<string, string> } };

async function student(id: number): Promise<Full> {
  const res = await call('GET', `/api/students/${id}`);
  expect(res.status).toBe(200);
  return (res.body as { student: Full }).student;
}

async function history(id: number): Promise<{ action: string }[]> {
  return ((await call('GET', `/api/students/${id}/history`)).body as { items: { action: string }[] }).items;
}

const code = (res: { body?: unknown }) => (res.body as ErrorBody).error.code;
const students = () => getStore().branches.get('pulikkal')!.students;

const NEW_STUDENT = {
  category: 'learning_licence',
  name: 'New Student',
  whatsapp: '9847012345',
  gender: 'male',
  dob: '2004-05-14',
  licence_class: 'LMV',
  enrol_date: '2026-12-20',
};
const NEW_BY_INSTRUCTOR = {
  category: 'learning_licence',
  name: 'Rahul Kumar',
  whatsapp: '9847055555',
  gender: 'male',
  dob: '2004-05-14',
  licence_class: 'LMV',
  enrol_date: '2026-12-20',
};

/** D-136: an instructor's student waits; staff approve the form as sent. Returns the new student's id. */
async function addByInstructorAndApprove(): Promise<number> {
  const sent = await call('POST', '/api/students/enrol', { body: NEW_BY_INSTRUCTOR, as: ARUN });
  const pendingId = (sent.body as { pending_student: { id: number } }).pending_student.id;
  const approved = await call('POST', `/api/pending-students/${pendingId}/approve`, { body: NEW_BY_INSTRUCTOR });
  return (approved.body as { student: { id: number } }).student.id;
}

beforeEach(() => {
  setStoreClock(TEST_CLOCK);
  setRememberedUserEmail(null);
  controls.set({ data: 'seed', speed: 'instant', offline: false, failNext: null });
  controls.reset();
});

describe('seed of docs/13 section 2 for D-105 and D-106', () => {
  it('has a date of birth for everyone but A08, and an application number for every licence type but A11', () => {
    for (const slug of ['pulikkal', 'branch2']) {
      const rows = getStore().branches.get(slug)!.students;
      expect(rows).toHaveLength(16);
      expect(rows.filter((s) => s.dob === null).map((s) => s.id)).toEqual([8]);
      for (const s of rows) if (s.dob) expect(s.dob).toMatch(/^(19|20)\d\d-\d\d-\d\d$/);
      // A11 is the student for `no_app_no`; the Learning students A13 and A16 have none and need none.
      expect(rows.filter((s) => !s.licence_app_no).map((s) => s.id)).toEqual([11, 13, 16]);
    }
  });

  it('has a learner’s test on today + 1 for A12 and today + 5 for A07, both Learner’s applied, and no other', () => {
    const rows = students();
    expect(rows.filter((s) => s.learners_test_date !== null).map((s) => s.id)).toEqual([7, 12]);
    expect(rows[11]).toMatchObject({ learners_test_date: '2026-12-21', stage: 'learners_applied' });
    expect(rows[6]).toMatchObject({ learners_test_date: '2026-12-25', stage: 'learners_applied' });
    // The students with a test date still to come are in the stage Test scheduled.
    for (const id of [3, 4, 5, 10]) expect(rows[id - 1].stage).toBe('test_scheduled');
  });
});

describe('date of birth (BR-STU-02, BR-STU-07, BR-STU-19, D-105)', () => {
  it('T-STU-31: needs dob when staff or an instructor add a student, and never the application number', async () => {
    const { dob: _dob, ...noDob } = NEW_STUDENT;
    const refused = await call('POST', '/api/students', { body: noDob });
    expect(refused.status).toBe(400);
    expect(code(refused)).toBe('VALIDATION');
    expect((refused.body as ErrorBody).error.fields).toHaveProperty('dob');
    expect(students()).toHaveLength(16);

    const saved = await call('POST', '/api/students', { body: NEW_STUDENT });
    expect(saved.status).toBe(200);
    expect((saved.body as { student: Full }).student).toMatchObject({
      dob: '2004-05-14',
      licence_app_no: null,
      learners_test_date: null,
    });

    const { dob: _dob2, ...enrolNoDob } = NEW_BY_INSTRUCTOR;
    const enrolRefused = await call('POST', '/api/students/enrol', { body: enrolNoDob, as: ARUN });
    expect(enrolRefused.status).toBe(400);
    expect((enrolRefused.body as ErrorBody).error.fields).toHaveProperty('dob');
    expect(students()).toHaveLength(17);

    // D-136: the instructor's student waits, with the dob in the form; the approval stores it.
    const enrolled = await call('POST', '/api/students/enrol', { body: NEW_BY_INSTRUCTOR, as: ARUN });
    expect(enrolled.status).toBe(200);
    expect(students()).toHaveLength(17);
    const waiting = (await call('GET', '/api/pending-students')).body as { items: { form: { dob: string } }[] };
    expect(waiting.items[0]?.form.dob).toBe('2004-05-14');
    const id = await addByInstructorAndApprove();
    expect(await student(id)).toMatchObject({ dob: '2004-05-14', licence_app_no: null });
  });

  it('T-STU-32: an edit does not ask for dob, may correct it, and may not remove it; an import row needs none', async () => {
    const renamed = await call('PATCH', '/api/students/8', { body: { name: 'Devika Suresh' } });
    expect(renamed.status).toBe(200);
    expect((renamed.body as { student: Full }).student).toMatchObject({ name: 'Devika Suresh', dob: null });

    // A student who has none may also be sent `dob: null`: there is nothing to remove.
    expect((await call('PATCH', '/api/students/8', { body: { dob: null } })).status).toBe(200);
    const set = await call('PATCH', '/api/students/8', { body: { dob: '2005-01-02' } });
    expect(set.status).toBe(200);
    expect((set.body as { student: Full }).student.dob).toBe('2005-01-02');

    const removed = await call('PATCH', '/api/students/8', { body: { dob: null, name: 'Changed' } });
    expect(removed.status).toBe(400);
    expect(code(removed)).toBe('VALIDATION');
    expect((removed.body as ErrorBody).error.fields).toHaveProperty('dob');
    // Nothing of the refused request is saved.
    expect(await student(8)).toMatchObject({ dob: '2005-01-02', name: 'Devika Suresh' });

    const a01 = await student(1);
    expect((await call('PATCH', '/api/students/1', { body: { dob: null } })).status).toBe(400);
    expect((await student(1)).dob).toBe(a01.dob);
    expect((await call('PATCH', '/api/students/1', { body: { dob: '2003-03-03' } })).status).toBe(200);

    const imported = await call('POST', '/api/students/bulk/commit', {
      body: {
        import_uid: 'imp-f22',
        file_name: 'old.csv',
        category: 'learning_licence',
        opening: false,
        send_welcome: false,
        include_duplicates: false,
        total_rows: 1,
        rows: [{ row_no: 1, name: 'Old Student', whatsapp: '9847077701', gender: 'male' }],
      },
    });
    expect(imported.body).toMatchObject({ imported: 1, skipped: [] });
    expect(students().at(-1)).toMatchObject({ name: 'Old Student', dob: null, learners_test_date: null });
  });
});

describe('application number before the tests (BR-STU-20, D-105)', () => {
  it('T-STU-33: a request for many skips the student with no number and saves the others', async () => {
    const a11 = await student(11);
    const untouched = async () => {
      expect(await student(11)).toEqual(a11);
      expect(await history(11)).toEqual([]);
    };

    const passed = await call('POST', '/api/students/learners-passed', {
      body: { student_ids: [1, 11], passed_on: '2026-12-15' },
    });
    expect(passed.status).toBe(200);
    const passedBody = passed.body as { updated: number; skipped: Skipped };
    expect(passedBody.updated).toBe(1);
    expect(passedBody.skipped).toEqual([expect.objectContaining({ reason: 'no_app_no' })]);
    expect(passedBody.skipped[0].student.id).toBe(11);
    expect((await student(1)).stage).toBe('learners_passed');
    await untouched();

    const dated = await call('POST', '/api/students/test-date', {
      body: { student_ids: [6, 11], test_date: '2026-12-28', confirm: ['TEST_BEFORE_30_DAYS'] },
    });
    expect(dated.status).toBe(200);
    expect(dated.body).toMatchObject({ updated: 1, skipped: [{ student: { id: 11 }, reason: 'no_app_no' }] });
    expect(await student(6)).toMatchObject({ test_date: '2026-12-28', stage: 'test_scheduled' });
    await untouched();

    const learners = await call('POST', '/api/students/learners-test-date', {
      body: { student_ids: [6, 11, 13], learners_test_date: '2026-12-26' },
    });
    expect(learners.status).toBe(200);
    expect(learners.body).toMatchObject({
      updated: 1,
      skipped: [
        { student: { id: 11 }, reason: 'no_app_no' },
        { student: { id: 13 }, reason: 'no_licence' },
      ],
    });
    expect((await student(6)).learners_test_date).toBe('2026-12-26');
    await untouched();

    // Clearing a date does not need the number.
    for (const [path, body] of [
      ['/api/students/test-date', { student_ids: [11], test_date: null }],
      ['/api/students/learners-test-date', { student_ids: [11], learners_test_date: null }],
    ] as const) {
      const cleared = await call('POST', path, { body });
      expect(cleared.status).toBe(200);
      expect(cleared.body).toEqual({ updated: 1, skipped: [] });
    }
  });

  it('T-STU-34: staff are refused for one student with APP_NO_REQUIRED, unless the number comes with the change', async () => {
    const a11 = await student(11);
    for (const body of [{ stage: 'test_passed' }, { learners_passed_on: '2026-12-15' }, { stage: 'licence_issued', name: 'Changed Name' }]) {
      const refused = await call('PATCH', '/api/students/11', { body });
      expect(refused.status).toBe(422);
      expect(code(refused)).toBe('APP_NO_REQUIRED');
    }
    expect(await student(11)).toEqual(a11);

    // Moving the stage back, and an edit of something else, need no number.
    const applied = await call('PATCH', '/api/students/11', { body: { stage: 'learners_applied' } });
    expect(applied.status).toBe(200);
    expect((await call('PATCH', '/api/students/11', { body: { notes: 'Called twice' } })).status).toBe(200);

    // A number of spaces is no number.
    const blank = await call('PATCH', '/api/students/11', { body: { stage: 'test_passed', licence_app_no: ' ' } });
    expect(code(blank)).toBe('APP_NO_REQUIRED');

    const both = await call('PATCH', '/api/students/11', {
      body: { stage: 'test_passed', licence_app_no: 'KL10/777/2026' },
    });
    expect(both.status).toBe(200);
    expect((both.body as { student: Full }).student).toMatchObject({
      stage: 'test_passed',
      licence_app_no: 'KL10/777/2026',
    });

    // A student who has the number is not held back, and a Learning student never needs it.
    expect((await call('PATCH', '/api/students/6', { body: { stage: 'test_failed' } })).status).toBe(200);
    expect((await call('PATCH', '/api/students/13', { body: { notes: 'No licence side' } })).status).toBe(200);
    // It is not a soft rule: `confirm` does not let it through.
    await call('PATCH', '/api/students/6', { body: { licence_app_no: null } });
    const confirmed = await call('PATCH', '/api/students/6', {
      body: { stage: 'test_passed', confirm: ['APP_NO_REQUIRED'] },
    });
    expect(confirmed.status).toBe(422);
  });

  it('T-STU-34: an instructor is refused too, and cannot send the number', async () => {
    // S: a student Arun added and staff approved (D-136).
    const id = await addByInstructorAndApprove();
    const before = await student(id);
    const stage = (body: object) => call('POST', `/api/students/${id}/stage`, { body, as: ARUN });

    for (const body of [
      { stage: 'learners_passed', passed_on: '2026-12-20' },
      { stage: 'test_scheduled', test_date: '2026-12-30' },
    ]) {
      const refused = await stage(body);
      expect(refused.status).toBe(422);
      expect(code(refused)).toBe('APP_NO_REQUIRED');
    }
    expect(await student(id)).toEqual(before);
    // D-113: the approval placed the student; the pass does not touch groups.
    expect(before.group?.name).toContain('Boys');
    // The body has no field for the number: only the office adds it.
    expect((await stage({ stage: 'learners_passed', passed_on: '2026-12-20', licence_app_no: 'KL10' })).status).toBe(400);

    const applied = await stage({ stage: 'learners_applied' });
    expect(applied.status).toBe(200);

    expect(
      (await call('PATCH', `/api/students/${id}`, { body: { licence_app_no: 'KL10/888/2026' } })).status,
    ).toBe(200);
    const saved = await stage({ stage: 'learners_passed', passed_on: '2026-12-20' });
    expect(saved.status).toBe(200);
    const answer = saved.body as { student: { stage: string } };
    expect(answer.student.stage).toBe('learners_passed');
    expect((await student(id)).group).toEqual(before.group);
  });
});

describe('learner’s test date (BR-STU-21, D-106)', () => {
  const setDate = (student_ids: number[], learners_test_date: string | null, as = STAFF) =>
    call('POST', '/api/students/learners-test-date', { body: { student_ids, learners_test_date }, as });

  it('T-STU-35: sets the date for many, moves Enrolled to Learner’s applied, and keeps the date after the pass', async () => {
    const set = await setDate([1, 2, 9], '2026-12-27');
    expect(set.status).toBe(200);
    expect(set.body).toMatchObject({ updated: 2, skipped: [{ student: { id: 9 }, reason: 'archived' }] });
    expect(await student(1)).toMatchObject({ stage: 'learners_applied', learners_test_date: '2026-12-27' });
    expect(await student(2)).toMatchObject({ stage: 'learners_passed', learners_test_date: '2026-12-27' });
    expect((await student(9)).learners_test_date).toBeNull();
    for (const id of [1, 2]) {
      expect((await history(id)).filter((a) => a.action === 'student.learners_test_date')).toHaveLength(1);
    }
    expect(await history(9)).toEqual([]);
    // Nothing is sent when the date is set (BR-WA-63 is the scheduler's, and the mock has none).
    expect(getStore().branches.get('pulikkal')!.outbox).toEqual([]);

    const passed = await call('POST', '/api/students/learners-passed', {
      body: { student_ids: [1], passed_on: '2026-12-20' },
    });
    expect(passed.body).toMatchObject({ updated: 1 });
    expect(await student(1)).toMatchObject({
      stage: 'learners_passed',
      learners_passed_on: '2026-12-20',
      learners_test_date: '2026-12-27',
    });

    const cleared = await setDate([1, 2], null);
    expect(cleared.body).toEqual({ updated: 2, skipped: [] });
    for (const id of [1, 2]) {
      expect(await student(id)).toMatchObject({ stage: 'learners_passed', learners_test_date: null });
    }

    const asInstructor = await setDate([1], '2026-12-27', ARUN);
    expect(asInstructor.status).toBe(403);
    expect(code(asInstructor)).toBe('FORBIDDEN');
  });

  it('T-STU-35: on a fresh seed the date takes A01 to Learner’s applied and clearing it brings A01 back', async () => {
    await setDate([1], '2026-12-27');
    expect((await student(1)).stage).toBe('learners_applied');
    await setDate([1], null);
    expect(await student(1)).toMatchObject({ stage: 'enrolled', learners_test_date: null });
    // A student in another stage keeps it both ways.
    await setDate([5], '2026-12-27');
    expect((await student(5)).stage).toBe('test_scheduled');
    await setDate([5], null);
    expect((await student(5)).stage).toBe('test_scheduled');
  });

  it('T-STU-35, T-STU-15: the date is in Student, in the staff row (StudentListRow, D-129) and, for the instructor, in StudentLite', async () => {
    await setDate([1], '2026-12-27');
    expect((await student(1)).learners_test_date).toBe('2026-12-27');

    const rows = ((await call('GET', '/api/students')).body as { items: Record<string, unknown>[] }).items;
    const row = rows.find((r) => r.id === 1)!;
    expect(row).toMatchObject({ learners_test_date: '2026-12-27', learners_passed_on: null });
    expect(Object.keys(row).sort()).toEqual(Object.keys(studentListRowSchema.shape).sort());

    const own = ((await call('GET', '/api/students', { as: ARUN })).body as { items: Record<string, unknown>[] }).items;
    const lite = own.find((r) => r.id === 1)!;
    expect(lite.learners_test_date).toBe('2026-12-27');
    // BR-STU-13: exactly the keys of StudentLite; no date of birth and no application number.
    expect(Object.keys(lite).sort()).toEqual(Object.keys(studentLiteSchema.shape).sort());
    for (const key of ['money', 'notes', 'group', 'safety', 'dob', 'licence_app_no']) {
      expect(lite).not.toHaveProperty(key);
    }
    const one = (await call('GET', '/api/students/1', { as: ARUN })).body as { student: Record<string, unknown> };
    expect(one.student.learners_test_date).toBe('2026-12-27');
  });

  it('clears the date when the student moves to Learning (BR-STU-09)', async () => {
    const moved = await call('PATCH', '/api/students/12', { body: { category: 'learning' } });
    expect((moved.body as { student: Full }).student).toMatchObject({
      stage: 'enrolled',
      learners_test_date: null,
    });
  });
});

describe('test lists (BR-DSH-08, D-107)', () => {
  type Dash = { tests: { learners: Record<string, unknown>[]; driving: Record<string, unknown>[] } };
  const dashboard = async () => {
    const res = await call('GET', '/api/dashboard', { query: { month: '2026-12' } });
    expect(res.status).toBe(200);
    return res.body as Dash;
  };
  const add = async (name: string, whatsapp: string) => {
    const res = await call('POST', '/api/students', {
      body: { ...NEW_STUDENT, name, whatsapp, licence_app_no: 'KL10/500/2026' },
    });
    expect(res.status).toBe(200);
    return (res.body as { student: { id: number } }).student.id;
  };

  it('T-DSH-14: lists every student with a test from today to today + 7, by date and name, and cuts nothing', async () => {
    const passer = await add('Passed Today', '9847013001');
    await call('POST', '/api/students/learners-test-date', {
      body: { student_ids: [passer], learners_test_date: '2026-12-20' },
    });
    expect((await dashboard()).tests.learners.map((s) => s.id)).toEqual([passer, 12, 7]);
    await call('POST', '/api/students/learners-passed', { body: { student_ids: [passer], passed_on: '2026-12-20' } });

    const far = await add('Far Away', '9847013002');
    await call('POST', '/api/students/test-date', { body: { student_ids: [far], test_date: '2026-12-28' } });

    // Added out of name order, to show the order is by name.
    const eleven: number[] = [];
    for (const n of [11, 3, 7, 1, 9, 5, 2, 10, 4, 8, 6]) {
      eleven[n - 1] = await add(`Bulk ${String(n).padStart(2, '0')}`, `98470140${String(n).padStart(2, '0')}`);
    }
    await call('POST', '/api/students/test-date', { body: { student_ids: eleven, test_date: '2026-12-22' } });

    const body = await dashboard();
    expect(body.tests.learners.map((s) => s.id)).toEqual([12, 7]);
    // A05 (today + 1), the eleven (today + 2), A03 and A10 (today + 3) by name, A04 (today + 7).
    expect(body.tests.driving.map((s) => s.id)).toEqual([5, ...eleven, 3, 10, 4]);
    expect(body.tests.driving).toHaveLength(15);
    // A03 is fully paid and is listed all the same.
    expect(body.tests.driving.find((s) => s.id === 3)).toMatchObject({ money: { balance_paise: 0 } });
    for (const item of [...body.tests.learners, ...body.tests.driving]) {
      expect(studentRowSchema.safeParse(item).success).toBe(true);
      expect(item).toHaveProperty('learners_test_date');
      expect(item).toHaveProperty('learners_passed_on');
    }
    expect(body).not.toHaveProperty('tests_soon');
  });

  it('leaves out an archived student and a student whose date has passed', async () => {
    await call('POST', '/api/students/5/archive', { body: { reason: 'Moved away' } });
    await call('POST', '/api/students/test-date', { body: { student_ids: [3], test_date: '2026-12-19' } });
    await call('POST', '/api/students/learners-test-date', {
      body: { student_ids: [12], learners_test_date: null },
    });
    const body = await dashboard();
    expect(body.tests.driving.map((s) => s.id)).toEqual([10, 4]);
    expect(body.tests.learners.map((s) => s.id)).toEqual([7]);
  });

  it('T-DSH-15: gives the instructor the three dates on every current student, and no money but the allowed fields', async () => {
    const res = await call('GET', '/api/dashboard/instructor', { as: ARUN });
    expect(res.status).toBe(200);
    const items = (res.body as { items: Record<string, unknown>[] }).items;
    for (const item of items) {
      for (const key of ['learners_test_date', 'learners_passed_on', 'test_date']) {
        expect(item).toHaveProperty(key);
      }
    }
    expect(items.find((s) => s.id === 12)?.learners_test_date).toBe('2026-12-21');
    // D-136: A07 (recorded under Suresh) and A05 (Licence Only, no classes) are in the list too.
    expect(items.map((s) => s.id)).toContain(7);
    expect(items.find((s) => s.id === 5)?.classes).toBeNull();
    const withoutAllowed = JSON.stringify(res.body)
      .replaceAll('balance_paise', '')
      .replaceAll('extra_class_fee_paise', '')
        .replaceAll('pending_collection_paise', '');
    expect(withoutAllowed).not.toContain('_paise');
    expect(withoutAllowed).not.toContain('money');
  });
});

describe('test reminder setting and templates (BR-WA-63, D-107)', () => {
  it('T-WA-35: only the Super Admin saves `test_reminder`; staff read it and an instructor does not', async () => {
    const read = async (as = STAFF) => (await call('GET', '/api/settings', { as })).body as Record<string, unknown>;
    expect((await read()).test_reminder).toEqual({ enabled: true, send_time: '18:00' });
    expect(await read(ARUN)).not.toHaveProperty('test_reminder');

    const value = { enabled: false, send_time: '18:00' };
    const asStaff = await call('PUT', '/api/settings/test_reminder', { body: value });
    expect(asStaff.status).toBe(403);
    expect((await read()).test_reminder).toEqual({ enabled: true, send_time: '18:00' });

    const saved = await call('PUT', '/api/settings/test_reminder', { body: value, as: OWNER });
    expect(saved.status).toBe(200);
    expect(saved.body).toEqual(value);
    expect((await read()).test_reminder).toEqual(value);
    expect(getStore().branches.get('pulikkal')!.activity[0]).toMatchObject({
      action: 'settings.update',
      after: { test_reminder: value },
    });

    for (const body of [{ enabled: true, send_time: '25:00' }, { enabled: true }, { ...value, days_before: [1] }]) {
      const bad = await call('PUT', '/api/settings/test_reminder', { body, as: OWNER });
      expect(bad.status).toBe(400);
      expect(code(bad)).toBe('VALIDATION');
    }
    // The other branch keeps its own value.
    expect((await read(headers('staff.b@test', 'branch2'))).test_reminder).toEqual({
      enabled: true,
      send_time: '18:00',
    });
  });

  it('T-WA-16: has twelve templates, the two test reminders among them with their variables', async () => {
    for (const dataset of ['seed', 'demo', 'empty'] as const) {
      controls.set({ data: dataset, speed: 'instant', offline: false, failNext: null });
      const items = ((await call('GET', '/api/wa/templates')).body as {
        items: { kind: string; enabled: boolean; variables: string[] }[];
      }).items;
      expect(items).toHaveLength(12);
      expect(items.every((t) => t.enabled)).toBe(true);
      const common = ['student_name', 'student_code', 'branch_name', 'branch_phone'];
      expect(items.find((t) => t.kind === 'learners_test_reminder')?.variables).toEqual([
        ...common,
        'learners_test_date',
      ]);
      expect(items.find((t) => t.kind === 'driving_test_reminder')?.variables).toEqual([...common, 'test_date']);
    }
  });

  it('previews both reminders in Malayalam with the date of the test, and saves a changed one', async () => {
    const preview = async (kind: string, body: object = {}) => {
      const res = await call('POST', `/api/wa/templates/${kind}/preview`, { body });
      expect(res.status).toBe(200);
      return (res.body as { text: string }).text;
    };
    // Sample values when no student is given.
    expect(await preview('learners_test_reminder')).toContain('ടെസ്റ്റ് തീയതി: 20-12-2026');
    expect(await preview('driving_test_reminder')).toContain('ടെസ്റ്റ് തീയതി: 20-12-2026');
    // A12 has the learner's test on today + 1, A05 the driving test.
    const learners = await preview('learners_test_reminder', { student_id: 12 });
    expect(learners).toContain('Roshan Kumar');
    expect(learners).toContain('ലേണേഴ്സ് ടെസ്റ്റിനെക്കുറിച്ച്');
    expect(learners).toContain('21-12-2026');
    const driving = await preview('driving_test_reminder', { student_id: 5 });
    expect(driving).toContain('ഡ്രൈവിംഗ് ടെസ്റ്റിനെക്കുറിച്ച്');
    expect(driving).toContain('21-12-2026');

    const saved = await call('PUT', '/api/wa/templates/driving_test_reminder', {
      body: { body: 'Test on {test_date}', enabled: false },
      as: OWNER,
    });
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({ kind: 'driving_test_reminder', enabled: false });
    expect(await preview('driving_test_reminder', { student_id: 5 })).toBe('Test on 21-12-2026');
  });

  it('holds one stored message of each reminder in the demo data set, and none in the seed', async () => {
    const kinds = async () =>
      ((await call('GET', '/api/wa/outbox')).body as { items: { template_kind: string; body: string; student: { id: number } | null }[] }).items;
    expect(await kinds()).toEqual([]);

    controls.set({ data: 'demo', speed: 'instant', offline: false, failNext: null });
    const demo = await kinds();
    const learners = demo.filter((m) => m.template_kind === 'learners_test_reminder');
    const driving = demo.filter((m) => m.template_kind === 'driving_test_reminder');
    expect(learners).toHaveLength(1);
    expect(driving).toHaveLength(1);
    expect(learners[0].student?.id).toBe(12);
    expect(learners[0].body).toContain('ടെസ്റ്റ് തീയതി: 21-12-2026');
    expect(driving[0].student?.id).toBe(5);
    expect(driving[0].body).toContain('ടെസ്റ്റ് തീയതി: 21-12-2026');
    // They are found by the kind filter of the log, and in the student's own messages.
    const filtered = (await call('GET', '/api/wa/outbox', { query: { template_kind: 'learners_test_reminder' } }))
      .body as { items: unknown[] };
    expect(filtered.items).toHaveLength(1);
    const own = (await call('GET', '/api/students/12/messages')).body as { items: { template_kind: string }[] };
    expect(own.items.map((m) => m.template_kind)).toContain('learners_test_reminder');
  });
});
