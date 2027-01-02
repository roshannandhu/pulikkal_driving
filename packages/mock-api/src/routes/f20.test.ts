import { beforeEach, describe, expect, it } from 'vitest';
import { controls } from '../controls';
import { handle } from '../handle';
import { setRememberedUserEmail, setStoreClock } from '../store';

// Stage F20 (D-090 to D-097): the three types, past students, the discount, the instructor's switches
// and actions, and the branch's own WhatsApp link, on the mock API.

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

type Row = {
  id: number;
  code: string;
  category: string;
  past: boolean;
  licence_no: string | null;
  licence_issued_on: string | null;
  instructor: { id: number; name: string } | null;
};

async function list(query: Record<string, string>, as = STAFF) {
  const res = await call('GET', '/api/students', { query, as });
  expect(res.status).toBe(200);
  return (res.body as { items: Row[] }).items;
}

beforeEach(() => {
  setStoreClock(TEST_CLOCK);
  setRememberedUserEmail(null);
  controls.set({ data: 'seed', speed: 'instant', offline: false, failNext: null });
  controls.reset();
});

describe('seed rows A13 to A16 and the instructor switches (docs/13 section 2)', () => {
  it('has a Learning student with a discount and three past students', async () => {
    const a13 = (await call('GET', '/api/students/13')).body as {
      student: {
        category: string;
        discount_paise: number;
        discount_reason: string | null;
        money: { total_fee_paise: number };
        past: boolean;
      };
    };
    expect(a13.student.category).toBe('learning');
    expect(a13.student.discount_paise).toBe(50000);
    expect(a13.student.discount_reason).toBe('Family discount');
    expect(a13.student.money.total_fee_paise).toBe(650000);
    expect(a13.student.past).toBe(false);

    const a14 = (await call('GET', '/api/students/14')).body as { student: Row };
    expect(a14.student).toMatchObject({
      category: 'learning_licence',
      past: true,
      licence_no: 'KL1020260001234',
      licence_issued_on: '2026-10-05',
    });
    const a15 = (await call('GET', '/api/students/15')).body as { student: Row };
    expect(a15.student).toMatchObject({ category: 'licence_only', past: true, instructor: null });
    const a16 = (await call('GET', '/api/students/16')).body as { student: Row };
    expect(a16.student).toMatchObject({ category: 'learning', past: true, licence_no: null });
  });

  it('gives Arun every switch and Suresh none, and tells an instructor his own on /api/me', async () => {
    const staff = (await call('GET', '/api/staff', { query: { instructors: '1' } })).body as {
      items: Array<{ name: string; permissions: { collect_fees: boolean; add_students: string[] } }>;
    };
    const arun = staff.items.find((s) => s.name === 'Arun')!;
    const suresh = staff.items.find((s) => s.name === 'Suresh')!;
    expect(arun.permissions).toEqual({
      collect_fees: true,
      add_extra_classes: true,
      add_students: ['learning_licence', 'learning', 'licence_only'],
    });
    expect(suresh.permissions).toEqual({ collect_fees: false, add_extra_classes: false, add_students: [] });

    const me = (await call('GET', '/api/me', { as: ARUN })).body as { instructor: unknown };
    expect(me.instructor).toEqual(arun.permissions);
    const meStaff = (await call('GET', '/api/me', { as: STAFF })).body as { instructor: unknown };
    expect(meStaff.instructor).toBeNull();
    const meOwner = (await call('GET', '/api/me', { as: OWNER })).body as { instructor: unknown };
    expect(meOwner.instructor).toBeNull();
  });
});

describe('past students (BR-STU-15, BR-STU-16, D-091)', () => {
  it('keeps them out of the default list and finds them with past=yes', async () => {
    const current = await list({});
    expect(current.map((s) => s.id)).not.toContain(14);
    expect(current.map((s) => s.id)).not.toContain(15);
    expect(current.map((s) => s.id)).not.toContain(16);
    expect(current).toHaveLength(12);

    expect((await list({ past: 'yes' })).map((s) => s.id).sort((a, b) => a - b)).toEqual([14, 15, 16]);
    expect(await list({ past: 'all' })).toHaveLength(15);
  });

  it('filters past students by instructor, licence number, licence date, gender and type, and sorts by licence date', async () => {
    const ids = async (query: Record<string, string>) =>
      (await list({ past: 'yes', ...query })).map((s) => s.id);
    // The default sort is newest first (`recent`).
    expect(await ids({ instructor_id: '1' })).toEqual([16, 14]);
    expect(await ids({ instructor_id: 'none' })).toEqual([15]);
    expect(await ids({ q: 'KL1020260001234' })).toEqual([14]);
    expect(await ids({ q: 'kl10202600007' })).toEqual([15]);
    expect(await ids({ licence_from: '2026-09-01', licence_to: '2026-12-31' })).toEqual([14]);
    expect(await ids({ gender: 'female' })).toEqual([15]);
    expect(await ids({ category: 'learning' })).toEqual([16]);
    expect(await ids({ licence_class: 'LMV', enrol_from: '2026-07-01', enrol_to: '2026-07-31' })).toEqual([14]);
    // Newest licence first, then by name; a student with no licence date comes last.
    expect(await ids({ sort: 'licence_date' })).toEqual([14, 15, 16]);
  });

  it('counts the folders by instructor, with the students without one last (EP-STU-16)', async () => {
    const folders = (await call('GET', '/api/students/past/folders')).body as {
      items: Array<{ instructor: { id: number; name: string } | null; count: number }>;
      total: number;
    };
    expect(folders.items).toEqual([
      { instructor: { id: 1, name: 'Arun' }, count: 2 },
      { instructor: null, count: 1 },
    ]);
    expect(folders.total).toBe(3);
  });

  it('finds a past student in the search with the past flag, which an instructor never sees', async () => {
    const staffSearch = (await call('GET', '/api/search', { query: { q: 'KL1020260001234' } })).body as {
      items: Array<{ id: number; past: boolean }>;
    };
    expect(staffSearch.items).toEqual([expect.objectContaining({ id: 14, past: true })]);
    const arunSearch = (await call('GET', '/api/search', { query: { q: 'KL1020260001234' }, as: ARUN })).body as {
      items: unknown[];
    };
    expect(arunSearch.items).toEqual([]);
  });

  it('makes a student current again with extra classes, and a Learning student past at the last class', async () => {
    const extra = await call('POST', '/api/students/16/extra-classes', { body: { count: 2 } });
    expect(extra.status).toBe(200);
    expect((await list({})).map((s) => s.id)).toContain(16);

    // A13 (Learning, 0/25): the 25th class makes the student past.
    for (let i = 0; i < 25; i += 1) {
      const done = await call('POST', '/api/students/13/classes', {
        body: { action: 'complete', class_date: '2026-12-20' },
      });
      expect(done.status).toBe(200);
    }
    expect((await list({})).map((s) => s.id)).not.toContain(13);
    expect((await list({ past: 'yes' })).map((s) => s.id)).toContain(13);
    const more = await call('POST', '/api/students/13/extra-classes', { body: { count: 1 } });
    expect(more.status).toBe(200);
    expect((await list({})).map((s) => s.id)).toContain(13);
  });

  it('counts only current students on the dashboard, by type (BR-DSH-02)', async () => {
    const dash = (await call('GET', '/api/dashboard', { query: { month: '2026-12' } })).body as {
      now: {
        students_active: number;
        students_learning_licence: number;
        students_learning: number;
        students_licence_only: number;
      };
    };
    expect(dash.now).toMatchObject({
      students_active: 12,
      students_learning_licence: 8,
      students_learning: 1,
      students_licence_only: 3,
    });
  });
});

describe('student types and the standard fee (BR-STU-02, BR-STU-05, D-090, D-095)', () => {
  const base = {
    name: 'New Student',
    whatsapp: '9847012345',
    gender: 'male',
    dob: '2004-05-14',
    licence_class: 'LMV',
    enrol_date: '2026-12-20',
  };

  it('takes the fee of the type from the licence class, and classes only for the two types that take them', async () => {
    const make = async (category: string, whatsapp: string, extra: object = {}) => {
      const res = await call('POST', '/api/students', { body: { ...base, whatsapp, category, ...extra } });
      expect(res.status).toBe(200);
      return (res.body as {
        student: { money: { total_fee_paise: number }; classes: unknown; instructor: unknown };
      }).student;
    };
    const ll = await make('learning_licence', '9847012301');
    const l = await make('learning', '9847012302');
    const lo = await make('licence_only', '9847012303');
    expect(ll.money.total_fee_paise).toBe(950000);
    expect(l.money.total_fee_paise).toBe(700000);
    expect(lo.money.total_fee_paise).toBe(350000);
    // D-147: the branch defaults, 25 road + 5 ground classes.
    expect(ll.classes).toMatchObject({ total_classes: 30, ground_total: 5, hours_per_class: 4 });
    expect(l.classes).not.toBeNull();
    expect(lo.classes).toBeNull();
    // BR-STU-05 (D-136): no student is given an instructor, and the form has no field for one.
    expect(ll.instructor).toBeNull();
    expect(lo.instructor).toBeNull();
    const withInstructor = await call('POST', '/api/students', {
      body: { ...base, whatsapp: '9847012304', category: 'learning', instructor_staff_id: 1 },
    });
    expect(withInstructor.status).toBe(400);
  });

  it('refuses a fee in the body, a class that is not offered for the type, and a discount above the standard fee', async () => {
    const withFee = await call('POST', '/api/students', {
      body: { ...base, category: 'learning_licence', total_fee_paise: 950000 },
    });
    expect(withFee.status).toBe(400);

    const notOffered = await call('POST', '/api/students', {
      body: { ...base, category: 'learning_licence', licence_class: 'RENEWAL' },
    });
    expect(notOffered.status).toBe(400);
    expect((notOffered.body as { error: { fields: Record<string, string> } }).error.fields).toHaveProperty(
      'licence_class',
    );
    const renewalOnly = await call('POST', '/api/students', {
      body: { ...base, whatsapp: '9847012399', category: 'licence_only', licence_class: 'RENEWAL' },
    });
    expect(renewalOnly.status).toBe(200);

    const tooMuch = await call('POST', '/api/students', {
      body: { ...base, category: 'learning_licence', discount_paise: 960000, discount_reason: 'Everything' },
    });
    expect(tooMuch.status).toBe(400);
    const noReason = await call('POST', '/api/students', {
      body: { ...base, category: 'learning_licence', discount_paise: 50000 },
    });
    expect(noReason.status).toBe(400);
  });

  it('subtracts a discount, records it and its reason, and checks the first payment against the fee to pay', async () => {
    const res = await call('POST', '/api/students', {
      body: {
        ...base,
        category: 'learning_licence',
        discount_paise: 50000,
        discount_reason: 'Family',
        initial_payment: { amount_paise: 900000, method: 'cash' },
      },
    });
    expect(res.status).toBe(200);
    const created = res.body as {
      student: {
        discount_paise: number;
        discount_reason: string | null;
        money: { total_fee_paise: number; balance_paise: number };
      };
    };
    expect(created.student.discount_paise).toBe(50000);
    expect(created.student.discount_reason).toBe('Family');
    expect(created.student.money).toMatchObject({ total_fee_paise: 900000, balance_paise: 0 });

    const over = await call('POST', '/api/students', {
      body: {
        ...base,
        whatsapp: '9847012346',
        category: 'learning_licence',
        discount_paise: 50000,
        discount_reason: 'Family',
        initial_payment: { amount_paise: 910000, method: 'cash' },
      },
    });
    expect(over.status).toBe(422);
    expect((over.body as { error: { code: string } }).error.code).toBe('AMOUNT_EXCEEDS_BALANCE');
  });

  it('moves a student between types without losing classes, and drops the licence side for Learning (BR-STU-09)', async () => {
    const patch = (id: number, category: string) =>
      call('PATCH', `/api/students/${id}`, { body: { category } });
    type Answer = {
      student: {
        classes: { total_classes: number; completed_classes: number } | null;
        instructor: unknown;
        stage: string;
        learners_passed_on: string | null;
        test_date: string | null;
      };
    };

    // A02 keeps 12 classes and the instructor when it moves to Learning; the licence side is cleared.
    const a02 = (await patch(2, 'learning')).body as Answer;
    expect(a02.student.classes?.completed_classes).toBe(12);
    expect(a02.student.instructor).toEqual({ id: 1, name: 'Arun' });
    expect(a02.student).toMatchObject({ stage: 'enrolled', learners_passed_on: null, test_date: null });
    const boys = (await call('GET', '/api/groups/1')).body as { members: unknown[] };
    expect(boys.members).toEqual([]);

    // A05 (Licence Only) gains the default classes when it moves to Learning + Licence.
    const a05 = (await patch(5, 'learning_licence')).body as Answer;
    expect(a05.student.classes).toMatchObject({ total_classes: 30, ground_total: 5, completed_classes: 0 });
    expect(a05.student.learners_passed_on).toBe('2026-11-12');

    // A01 (0 classes) loses them and the instructor when it becomes Licence Only.
    const a01 = (await patch(1, 'licence_only')).body as Answer;
    expect(a01.student.classes).toBeNull();
    expect(a01.student.instructor).toBeNull();
  });

  it('keeps the licence number and date when the stage is set to Licence issued, and defaults the date to today', async () => {
    const withNumber = await call('PATCH', '/api/students/3', {
      body: { stage: 'licence_issued', licence_no: 'KL10-2026-5', licence_issued_on: '2026-12-18' },
    });
    expect(withNumber.status).toBe(200);
    expect((withNumber.body as { student: Row }).student).toMatchObject({
      licence_no: 'KL10-2026-5',
      licence_issued_on: '2026-12-18',
      past: true,
    });
    const bare = await call('PATCH', '/api/students/6', { body: { stage: 'licence_issued' } });
    expect((bare.body as { student: Row }).student).toMatchObject({
      licence_no: null,
      licence_issued_on: '2026-12-20',
      past: true,
    });
    const back = await call('PATCH', '/api/students/3', { body: { stage: 'test_passed' } });
    expect((back.body as { student: Row }).student.past).toBe(false);
  });

  it('skips a Learning student when marking the learner’s test passed or setting a test date', async () => {
    const passed = await call('POST', '/api/students/learners-passed', {
      body: { student_ids: [13], passed_on: '2026-12-15' },
    });
    expect((passed.body as { skipped: Array<{ reason: string }> }).skipped).toEqual([
      expect.objectContaining({ reason: 'no_licence' }),
    ]);
    const dated = await call('POST', '/api/students/test-date', {
      body: { student_ids: [13], test_date: '2027-01-20' },
    });
    expect(dated.body).toMatchObject({ updated: 0, skipped: [{ reason: 'no_licence' }] });
  });
});

describe('the discount (BR-FEE-18, D-095)', () => {
  const discount = (id: number, body: object, as = STAFF) =>
    call('POST', `/api/students/${id}/discount`, { body, as });
  type Answer = {
    student: {
      discount_paise: number;
      discount_reason: string | null;
      money: { total_fee_paise: number; balance_paise: number };
    };
  };

  it('moves the fee to pay by the difference and clears it with 0', async () => {
    const given = await discount(1, { discount_paise: 100000, reason: 'Family' });
    expect(given.status).toBe(200);
    expect((given.body as Answer).student).toMatchObject({
      discount_paise: 100000,
      discount_reason: 'Family',
      money: { total_fee_paise: 900000, balance_paise: 900000 },
    });
    const changed = await discount(1, { discount_paise: 150000, reason: 'Family and friend' });
    expect((changed.body as Answer).student.money.total_fee_paise).toBe(850000);
    const removed = await discount(1, { discount_paise: 0 });
    expect((removed.body as Answer).student).toMatchObject({
      discount_paise: 0,
      discount_reason: null,
      money: { total_fee_paise: 1000000 },
    });
  });

  it('refuses a discount without a reason, above the fee, or that takes the fee below what was paid', async () => {
    expect((await discount(1, { discount_paise: 100000 })).status).toBe(400);
    expect((await discount(1, { discount_paise: 2000000, reason: 'Too much' })).status).toBe(400);
    // A02 paid 5,000 of 10,000: a discount of 6,000 would leave a fee of 4,000.
    const below = await discount(2, { discount_paise: 600000, reason: 'Hardship' });
    expect(below.status).toBe(422);
    expect((below.body as { error: { code: string } }).error.code).toBe('FEE_BELOW_PAID');
  });

  it('is for staff and the owner only; an instructor gets FORBIDDEN, and never sees a discount', async () => {
    expect((await discount(2, { discount_paise: 100000, reason: 'Family' }, ARUN)).status).toBe(403);
    expect((await discount(2, { discount_paise: 100000, reason: 'Family' }, OWNER)).status).toBe(200);
    const lite = (await call('GET', '/api/students/2', { as: ARUN })).body as { student: object };
    expect(JSON.stringify(lite)).not.toContain('discount');
    expect(JSON.stringify(lite)).not.toContain('past');
    expect(JSON.stringify(lite)).not.toContain('licence_no');
  });

  it('writes an audit row student.discount with the discount and the fee before and after', async () => {
    await discount(1, { discount_paise: 100000, reason: 'Family' });
    const history = (await call('GET', '/api/students/1/history')).body as {
      items: Array<{ action: string; before: Record<string, number> | null; after: Record<string, number> | null }>;
    };
    const row = history.items.find((h) => h.action === 'student.discount');
    expect(row?.before).toMatchObject({ discount_paise: 0, total_fee_paise: 1000000 });
    expect(row?.after).toMatchObject({ discount_paise: 100000, total_fee_paise: 900000 });
  });
});

describe('what an instructor may do (BR-STU-17, BR-STU-18, BR-STU-19, D-092 to D-094)', () => {
  const ownerSets = (body: object, id = 1) =>
    call('PATCH', `/api/staff/${id}`, { body, as: OWNER });

  it('lets only the owner change the switches, and audits the change', async () => {
    const owner = await ownerSets({ permissions: { collect_fees: false } });
    expect(owner.status).toBe(200);
    expect((owner.body as { permissions: { collect_fees: boolean; add_students: string[] } }).permissions).toEqual({
      collect_fees: false,
      add_extra_classes: true,
      add_students: ['learning_licence', 'learning', 'licence_only'],
    });
    expect((await call('PATCH', '/api/staff/1', { body: { permissions: { collect_fees: true } }, as: STAFF })).status).toBe(403);
    expect((await call('PATCH', '/api/staff/1', { body: { permissions: { collect_fees: true } }, as: ARUN })).status).toBe(403);
    // Branch staff may still change the other fields.
    expect((await call('PATCH', '/api/staff/1', { body: { notes: 'Senior' }, as: STAFF })).status).toBe(200);

    const audit = (await call('GET', '/api/audit', { as: OWNER })).body as {
      items: Array<{ action: string; before: unknown; after: unknown }>;
    };
    const row = audit.items.find((a) => a.action === 'staff.permissions');
    expect(row?.before).toMatchObject({ collect_fees: true });
    expect(row?.after).toMatchObject({ collect_fees: false });
  });

  it('refuses collecting and extra classes while the switch is off, and allows them when it is on', async () => {
    expect((await call('POST', '/api/students/2/collect', { body: { amount_paise: 100000, method: 'cash' }, as: ARUN })).status).toBe(200);
    expect((await call('POST', '/api/students/2/extra-classes', { body: { count: 1 }, as: ARUN })).status).toBe(200);

    await ownerSets({ permissions: { collect_fees: false, add_extra_classes: false } });
    const me = (await call('GET', '/api/me', { as: ARUN })).body as {
      instructor: { collect_fees: boolean; add_extra_classes: boolean };
    };
    expect(me.instructor).toMatchObject({ collect_fees: false, add_extra_classes: false });
    expect((await call('POST', '/api/students/2/collect', { body: { amount_paise: 100000, method: 'cash' }, as: ARUN })).status).toBe(403);
    expect((await call('POST', '/api/students/2/extra-classes', { body: { count: 1 }, as: ARUN })).status).toBe(403);
    // The office is not affected.
    expect((await call('POST', '/api/students/2/extra-classes', { body: { count: 1 }, as: STAFF })).status).toBe(200);
  });

  it('lets an instructor set the stage of any current student with a licence (T-ROLE-17, D-136)', async () => {
    const stage = (id: number, body: object) => call('POST', `/api/students/${id}/stage`, { body, as: ARUN });
    expect((await stage(2, { stage: 'test_failed' })).status).toBe(200);
    // A07 is recorded under Suresh and A05 is Licence Only: both are current students of the branch.
    expect((await stage(7, { stage: 'test_failed' })).status).toBe(200);
    expect((await stage(5, { stage: 'test_failed' })).status).toBe(200);

    // A01 has no pass date: the date is needed. The pass does not touch groups (D-113).
    expect((await stage(1, { stage: 'learners_passed' })).status).toBe(400);
    const passed = await stage(1, { stage: 'learners_passed', passed_on: '2026-12-15' });
    expect(passed.status).toBe(200);
    expect(passed.body).toMatchObject({ past: false, student: { id: 1, stage: 'learners_passed' } });
    const boys = (await call('GET', '/api/groups/1')).body as {
      members: Array<{ student: { id: number }; wa_added_at: string | null }>;
    };
    expect(boys.members.find((m) => m.student.id === 1)).toBeUndefined();

    const history = (await call('GET', '/api/students/2/history')).body as {
      items: Array<{ action: string; actor_name: string }>;
    };
    expect(history.items.find((h) => h.action === 'student.stage')?.actor_name).toBe('Arun');
  });

  it('makes a student past at Licence issued: the student leaves the instructor’s lists and can no longer be reached', async () => {
    const res = await call('POST', '/api/students/3/stage', {
      body: { stage: 'licence_issued', licence_no: 'KL10-2026-9' },
      as: ARUN,
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ past: true });
    const own = await list({}, ARUN);
    expect(own.map((s) => s.id)).not.toContain(3);
    expect((await call('GET', '/api/students/3', { as: ARUN })).status).toBe(403);
    expect((await call('POST', '/api/students/3/classes', { body: { action: 'complete' }, as: ARUN })).status).toBe(403);
    // D-136: the branch's 12 current students less A03.
    const dash = (await call('GET', '/api/dashboard/instructor', { as: ARUN })).body as { students: number };
    expect(dash.students).toBe(11);
  });

  it('does not let staff or the owner use the instructor-only actions', async () => {
    expect((await call('POST', '/api/students/1/stage', { body: { stage: 'enrolled' }, as: STAFF })).status).toBe(403);
    expect((await call('POST', '/api/students/enrol', { body: {}, as: STAFF })).status).toBe(403);
    expect((await call('POST', '/api/students/enrol', { body: {}, as: OWNER })).status).toBe(403);
  });

  it('keeps a student added by an instructor waiting; the approval makes the student and the request (T-STU-30, D-136)', async () => {
    const res = await call('POST', '/api/students/enrol', {
      as: ARUN,
      body: {
        category: 'learning_licence',
        name: 'Rahul Kumar',
        whatsapp: '9847055555',
        gender: 'male',
        dob: '2004-05-14',
        licence_class: 'LMV',
        enrol_date: '2026-12-20',
        notes: 'Pays the rest on Monday',
        payment: { amount_paise: 200000, method: 'cash' },
      },
    });
    expect(res.status).toBe(200);
    const answer = res.body as { pending_student: { id: number; name: string; payment: unknown } };
    expect(answer.pending_student).toMatchObject({
      name: 'Rahul Kumar',
      category: 'learning_licence',
      licence_class: 'LMV',
      payment: { amount_paise: 200000, method: 'cash' },
    });
    // The instructor never gets the notes back, and nothing else is made: no student, code or request.
    expect(JSON.stringify(answer)).not.toContain('Pays the rest');
    expect(Object.keys(answer)).toEqual(['pending_student']);
    const staffList = async () => (await list({ q: 'Rahul Kumar' })).map((s) => s.id);
    expect(await staffList()).toEqual([]);
    const outbox = async () =>
      ((await call('GET', '/api/wa/outbox')).body as { items: Array<{ template_kind: string }> }).items;
    expect((await outbox()).filter((i) => i.template_kind === 'welcome')).toHaveLength(0);
    const collections = async () =>
      ((await call('GET', '/api/pending-collections')).body as {
        items: Array<{ id: number; student: { id: number }; instructor: { name: string }; amount_paise: number; requested_at: string }>;
      }).items;
    expect(await collections()).toHaveLength(0);
    const home = (await call('GET', '/api/dashboard/instructor', { as: ARUN })).body as {
      pending: Array<{ name: string }>;
    };
    expect(home.pending.map((p) => p.name)).toEqual(['Rahul Kumar']);

    // Staff read the form and approve it with a discount.
    const waiting = (await call('GET', '/api/pending-students')).body as {
      items: Array<{ id: number; requested_at: string; form: { notes?: string }; instructor: { name: string } }>;
    };
    expect(waiting.items).toHaveLength(1);
    expect(waiting.items[0]).toMatchObject({ instructor: { name: 'Arun' }, form: { notes: 'Pays the rest on Monday' } });
    expect((await call('GET', '/api/pending-students', { as: ARUN })).status).toBe(403);
    const approved = await call('POST', `/api/pending-students/${waiting.items[0].id}/approve`, {
      body: {
        category: 'learning_licence',
        name: 'Rahul K',
        whatsapp: '9847055555',
        gender: 'male',
        dob: '2004-05-14',
        licence_class: 'LMV',
        enrol_date: '2026-12-20',
        discount_paise: 50000,
        discount_reason: 'Family discount',
      },
    });
    expect(approved.status).toBe(200);
    const body = approved.body as {
      student: { id: number; code: string; name: string; instructor: unknown; money: { total_fee_paise: number; balance_paise: number } };
      message: string;
      collection: { id: number; amount_paise: number; instructor: { name: string }; requested_at: string } | null;
    };
    expect(body.student).toMatchObject({ name: 'Rahul K', instructor: null });
    expect(body.student.money.total_fee_paise).toBe(900000);
    expect(body.student.money.balance_paise).toBe(900000);
    expect(body.message).toBe('queued');
    expect(body.collection).toMatchObject({ amount_paise: 200000, instructor: { name: 'Arun' } });
    expect(body.collection?.requested_at).toBe(waiting.items[0].requested_at);
    expect((await outbox()).filter((i) => i.template_kind === 'welcome')).toHaveLength(1);
    expect((await call('GET', '/api/pending-students')).body).toMatchObject({ items: [] });
    // A second decision answers WRONG_STATUS.
    const again = await call('POST', `/api/pending-students/${waiting.items[0].id}/reject`, { body: { reason: 'Too late now' } });
    expect(again.status).toBe(409);
    expect((await list({}, ARUN)).map((s) => s.id)).toContain(body.student.id);

    // The money becomes a payment only through EP-PAY-14.
    const approvedMoney = await call('POST', `/api/pending-collections/${body.collection!.id}/approve`, {});
    expect(approvedMoney.status).toBe(200);
    expect((approvedMoney.body as { money: { balance_paise: number } }).money.balance_paise).toBe(700000);
    expect((await outbox()).filter((i) => i.template_kind === 'payment_received')).toHaveLength(1);
  });

  it('shows a Licence Only student added by an instructor in every instructor list once approved (D-136)', async () => {
    const res = await call('POST', '/api/students/enrol', {
      as: ARUN,
      body: {
        category: 'licence_only',
        name: 'Anju Das',
        whatsapp: '9847055556',
        gender: 'female',
        dob: '2004-05-14',
        licence_class: 'LMV',
        enrol_date: '2026-12-20',
      },
    });
    expect(res.status).toBe(200);
    const pendingId = (res.body as { pending_student: { id: number; payment: unknown } }).pending_student.id;
    expect((res.body as { pending_student: { payment: unknown } }).pending_student.payment).toBeNull();
    const approved = await call('POST', `/api/pending-students/${pendingId}/approve`, {
      body: {
        category: 'licence_only',
        name: 'Anju Das',
        whatsapp: '9847055556',
        gender: 'female',
        dob: '2004-05-14',
        licence_class: 'LMV',
        enrol_date: '2026-12-20',
      },
    });
    expect(approved.status).toBe(200);
    const student = (approved.body as { student: { id: number }; collection: unknown });
    expect(student.collection).toBeNull();
    const own = await list({}, ARUN);
    const lite = own.find((s) => s.id === student.student.id) as { classes: unknown } | undefined;
    expect(lite).toBeDefined();
    expect(lite?.classes).toBeNull();
    expect((await call('GET', `/api/students/${student.student.id}`, { as: ARUN })).status).toBe(200);
  });

  it('refuses a type whose switch is off, a payment above the fee, and a payment by bank', async () => {
    const body = {
      category: 'learning',
      name: 'Rahul Kumar',
      whatsapp: '9847055557',
      gender: 'male',
      dob: '2004-05-14',
      licence_class: 'LMV',
      enrol_date: '2026-12-20',
    };
    await ownerSets({ permissions: { add_students: ['learning_licence'] } });
    expect((await call('POST', '/api/students/enrol', { body, as: ARUN })).status).toBe(403);
    const allowed = { ...body, category: 'learning_licence' };
    const over = await call('POST', '/api/students/enrol', {
      body: { ...allowed, payment: { amount_paise: 960000, method: 'cash' } },
      as: ARUN,
    });
    expect(over.status).toBe(422);
    expect((await call('POST', '/api/students/enrol', {
      body: { ...allowed, payment: { amount_paise: 100000, method: 'bank' } },
      as: ARUN,
    })).status).toBe(400);

    await ownerSets({ permissions: { add_students: [] } });
    expect((await call('POST', '/api/students/enrol', { body: allowed, as: ARUN })).status).toBe(403);
  });

  it('shows the standard fees only for the types the instructor may add', async () => {
    type Options = Array<{ licence_class: string; category: string; standard_fee_paise: number }>;
    const settings = async () =>
      (await call('GET', '/api/settings', { as: ARUN })).body as { enrol_options?: Options };
    const all = (await settings()).enrol_options!;
    expect(all.find((o) => o.licence_class === 'LMV' && o.category === 'learning')?.standard_fee_paise).toBe(700000);
    // A type with classes is left out where its fee is 0; Licence Only is offered for Renewal.
    expect(all.some((o) => o.licence_class === 'RENEWAL' && o.category !== 'licence_only')).toBe(false);
    expect(all.some((o) => o.licence_class === 'RENEWAL' && o.category === 'licence_only')).toBe(true);

    await ownerSets({ permissions: { add_students: ['learning'] } });
    const only = (await settings()).enrol_options!;
    expect(only.every((o) => o.category === 'learning')).toBe(true);

    await ownerSets({ permissions: { add_students: [] } });
    expect(await settings()).not.toHaveProperty('enrol_options');
    // The office never gets the instructor's list.
    expect((await call('GET', '/api/settings')).body).not.toHaveProperty('enrol_options');
  });
});

describe('branch staff link their own WhatsApp number (BR-WA-07, D-097)', () => {
  const B2 = headers('staff.b@test', 'branch2');

  it('reads no sender, creates one for the branch on the first link, and connects after 8 seconds', async () => {
    const none = (await call('GET', '/api/wa/link', { as: B2 })).body as { status: string };
    expect(none.status).toBe('none');

    const started = await call('POST', '/api/wa/link', { body: { method: 'qr' }, as: B2 });
    expect(started.status).toBe(200);
    expect(started.body).toMatchObject({ status: 'pairing', link_method: 'qr' });
    expect((started.body as { qr_payload: string | null }).qr_payload).toBeTruthy();

    // The branch now has a sender with the default limits, and the owner sees it.
    const senders = (await call('GET', '/api/admin/wa/senders', { as: OWNER })).body as {
      items: Array<{ label: string; per_day: number; branches: Array<{ slug: string }> }>;
    };
    const created = senders.items.find((s) => s.branches.some((b) => b.slug === 'branch2'));
    expect(created?.per_day).toBe(150);
    expect(created?.label).toBe('Branch 2 number');

    setStoreClock(() => new Date('2026-12-20T04:30:09Z'));
    const connected = (await call('GET', '/api/wa/link', { as: B2 })).body as { status: string; phone: string | null };
    expect(connected.status).toBe('connected');
    expect(connected.phone).not.toBeNull();

    // A working number is replaced only after the owner logs it out.
    const again = await call('POST', '/api/wa/link', { body: { method: 'qr' }, as: B2 });
    expect(again.status).toBe(409);
    expect((again.body as { error: { code: string } }).error.code).toBe('WRONG_STATUS');
  });

  it('links by code with the number, and refuses a branch whose number is connected', async () => {
    const byCode = await call('POST', '/api/wa/link', {
      body: { method: 'code', phone: '919847000123' },
      as: B2,
    });
    expect(byCode.status).toBe(200);
    expect(byCode.body).toMatchObject({ status: 'pairing', link_method: 'code', pairing_code: 'ABCD1234' });

    // pulikkal already has a connected number (docs/13 §2).
    const connected = await call('POST', '/api/wa/link', { body: { method: 'qr' } });
    expect(connected.status).toBe(409);
  });

  it('lets staff link again after the owner logs the number out, and keeps limits and log-out with the owner', async () => {
    const sender = (await call('GET', '/api/wa/status')).body as { sender: { label: string } | null };
    expect(sender.sender).not.toBeNull();
    expect((await call('POST', '/api/admin/wa/senders/1/logout', { as: OWNER })).status).toBe(200);
    const again = await call('POST', '/api/wa/link', { body: { method: 'qr' } });
    expect(again.status).toBe(200);
    expect(again.body).toMatchObject({ status: 'pairing' });

    expect((await call('PATCH', '/api/admin/wa/senders/1', { body: { per_day: 100 } })).status).toBe(403);
    expect((await call('POST', '/api/admin/wa/senders/1/logout')).status).toBe(403);
  });

  it('is for branch staff and the owner; an instructor gets FORBIDDEN', async () => {
    expect((await call('POST', '/api/wa/link', { body: { method: 'qr' }, as: ARUN })).status).toBe(403);
    expect((await call('GET', '/api/wa/link', { as: ARUN })).status).toBe(403);
  });

  it('records who linked in the owner’s activity log', async () => {
    await call('POST', '/api/wa/link', { body: { method: 'qr' }, as: B2 });
    const log = (await call('GET', '/api/admin/audit', { as: OWNER })).body as {
      items: Array<{ action: string; actor_name: string }>;
    };
    expect(log.items.find((a) => a.action === 'sender.link')?.actor_name).toBe('Branch 2 Staff');
  });
});
