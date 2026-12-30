import { env, SELF } from 'cloudflare:test';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { hashPassword } from '../../src/lib/password';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { authHeaders, SAMPLE_PASSWORD, seedTestDatabases, signInAs } from '../seed';

// D-136: a student an instructor adds waits in `pending_students` until staff or the Super Admin approve it
// (EP-STU-24) or reject it (EP-STU-25). T-DSH-20, T-STU-47 to T-STU-53, T-ISO-13, T-ROLE-24 to T-ROLE-26, T-FEE-39.
type Session = Awaited<ReturnType<typeof signInAs>>;
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

let keySeq = 0;
async function send(
  session: Session,
  method: string,
  path: string,
  body?: unknown,
  extra: Record<string, string> = {},
  key?: string,
) {
  const res = await SELF.fetch(`http://localhost${path}`, {
    method,
    headers: authHeaders(session, {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(method === 'GET' ? {} : { 'Idempotency-Key': key ?? `ps-key-${(keySeq += 1)}` }),
      ...extra,
    }),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, replay: res.headers.get('Idempotent-Replay'), body: (text ? JSON.parse(text) : null) as Json };
}
const get = (s: Session, path: string, extra?: Record<string, string>) => send(s, 'GET', path, undefined, extra);
const post = (s: Session, path: string, body?: unknown, extra?: Record<string, string>, key?: string) =>
  send(s, 'POST', path, body, extra, key);
const B = () => env.DB_BRANCH_PULIKKAL;
const B2 = () => env.DB_BRANCH_BRANCH2;
const one = <T = Json>(d1: D1Database, sqlText: string, ...binds: unknown[]) =>
  d1.prepare(sqlText).bind(...binds).first<T>();
const statusOf = async (d1: D1Database, id: number) =>
  (await one<{ status: string }>(d1, 'SELECT status FROM pending_students WHERE id = ?1', id))?.status;
const studentCounter = async (d1: D1Database = B()) =>
  (await one<{ value: number }>(d1, "SELECT value FROM counters WHERE name = 'student'"))!.value;

let phoneSeq = 0;
/** An InstructorEnrolForm (`05` §3) with a phone no seed student has. */
const form = (name: string, extra: Json = {}): Json => ({
  category: 'learning_licence',
  name,
  whatsapp: `98471${70000 + (phoneSeq += 1)}`,
  gender: 'male',
  dob: '2003-03-03',
  licence_class: 'LMV',
  enrol_date: '2026-12-20',
  ...extra,
});
/** The staff form of EP-STU-24: the instructor's form without the money they took. */
const staffForm = (f: Json, extra: Json = {}) => {
  const { payment: _taken, ...rest } = f;
  return { ...rest, ...extra };
};
/** A waiting row written directly, for another branch or a fixed id. */
async function insertWaiting(d1: D1Database, id: number, uidValue: string, f: Json) {
  await d1
    .prepare(
      `INSERT INTO pending_students (id, uid, instructor_staff_id, form_json, requested_at)
       VALUES (?1, ?2, 1, ?3, '2026-12-20T04:00:00Z')`,
    )
    .bind(id, uidValue, JSON.stringify(f))
    .run();
}
/** Row counts of every table of a branch database. */
async function tableCounts(d1: D1Database) {
  const tables = await d1
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'")
    .all<{ name: string }>();
  const counts: Record<string, number> = {};
  for (const { name } of tables.results) {
    counts[name] = (await d1.prepare(`SELECT COUNT(*) AS n FROM "${name}"`).first<{ n: number }>())!.n;
  }
  return counts;
}
const changed = (before: Record<string, number>, after: Record<string, number>) =>
  Object.fromEntries(Object.keys(after).filter((k) => after[k] !== before[k]).map((k) => [k, after[k] - before[k]]));

describe('Students added by instructors wait for approval (D-136)', () => {
  let staff: Session;
  let staffB: Session;
  let owner: Session;
  let arun: Session;
  let instructorB: Session;
  let vehicle: Session;
  let staffName: string;
  const P = { 'X-Branch': 'pulikkal' };

  const request = async (f: Json, key?: string) => {
    const res = await post(arun, '/api/students/enrol', f, {}, key);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return res.body.pending_student.id as number;
  };
  const approve = (id: number, body: Json, s: Session = staff, extra?: Record<string, string>, key?: string) =>
    post(s, `/api/pending-students/${id}/approve`, body, extra, key);
  const reject = (id: number, reason: string, s: Session = staff, extra?: Record<string, string>) =>
    post(s, `/api/pending-students/${id}/reject`, { reason }, extra);

  beforeAll(async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    await seedTestDatabases(env);
    staff = await signInAs('staff.a@test');
    staffB = await signInAs('staff.b@test');
    owner = await signInAs('owner@test');
    arun = await signInAs('instructor.a@test');
    instructorB = await signInAs('instructor.b@test');
    vehicle = await signInAs('vehicle.a@test');
    staffName = (await one<{ name: string }>(env.DB_CENTRAL, "SELECT name FROM users WHERE email = 'staff.a@test'"))!.name;
  });
  beforeEach(() => setTestClock(DEFAULT_TEST_CLOCK));
  afterAll(() => resetTestClock());

  it('T-DSH-20: STUDENTS_TO_APPROVE counts the waiting students, leaves the dashboard alone, and NO_INSTRUCTOR is gone', async () => {
    const alerts = async (s: Session, extra?: Record<string, string>) => (await get(s, '/api/alerts', extra)).body.items as Json[];
    const toApprove = async (s: Session, extra?: Record<string, string>) =>
      (await alerts(s, extra)).find((a) => a.code === 'STUDENTS_TO_APPROVE');
    // A08 is a current student with no instructor (seed): still no NO_INSTRUCTOR.
    expect((await alerts(staff)).map((a) => a.code)).not.toContain('NO_INSTRUCTOR');
    expect(await toApprove(staff)).toBeUndefined();
    const figures = async () => {
      const d = (await get(staff, '/api/dashboard?month=2026-12')).body;
      return { month: d.month, now: d.now, tests: d.tests };
    };
    const before = await figures();

    const f1 = form('Alert One');
    const f2 = form('Alert Two');
    const id1 = await request(f1);
    const id2 = await request(f2);
    for (const [s, extra] of [
      [staff, undefined],
      [owner, P],
    ] as const) {
      expect(await toApprove(s, extra)).toMatchObject({
        level: 'warning',
        count: 2,
        message: '2 students added by instructors are waiting for your approval.',
        link: '/b/pulikkal',
      });
      expect((await alerts(s, extra)).map((a) => a.code)).not.toContain('NO_INSTRUCTOR');
    }
    // The waiting students are not students yet: no count of the dashboard moves.
    expect(await figures()).toEqual(before);

    expect((await reject(id1, 'Duplicate entry')).status).toBe(200);
    expect(await toApprove(staff)).toMatchObject({
      count: 1,
      message: '1 student added by an instructor is waiting for your approval.',
    });
    expect((await approve(id2, staffForm(f2))).status).toBe(200);
    expect(await toApprove(staff)).toBeUndefined();
    expect((await alerts(staff)).map((a) => a.code)).not.toContain('NO_INSTRUCTOR');
  });

  it('T-STU-47: an instructor request writes only the waiting row and its audit row; the student is in no staff list', async () => {
    const before = await tableCounts(B());
    const counter = await studentCounter();
    const full = form('Nikhil Raj', {
      alt_phone: '9847179999',
      address: 'Near the bus stand, Pulikkal',
      licence_app_no: 'APP-2026-778',
      notes: 'Pays the rest on Monday',
      payment: { amount_paise: 150000, method: 'upi', reference: 'UPI-778' },
    });
    const sent = await post(arun, '/api/students/enrol', full, {}, 'stu-47');
    expect(sent.status, JSON.stringify(sent.body)).toBe(200);
    const id = sent.body.pending_student.id as number;

    const row = await one<Json>(B(), 'SELECT * FROM pending_students WHERE id = ?1', id);
    expect(row).toMatchObject({ instructor_staff_id: 1, status: 'pending', decided_at: null, student_id: null });
    expect(JSON.parse(row!.form_json)).toMatchObject({ name: 'Nikhil Raj', notes: 'Pays the rest on Monday', enrol_date: '2026-12-20' });
    const audit = await one<Json>(B(), "SELECT actor_name FROM audit_log WHERE action = 'student.request' ORDER BY id DESC");
    expect(audit).toEqual({ actor_name: 'Arun' });
    expect(changed(before, await tableCounts(B()))).toEqual({ audit_log: 1, idempotency_keys: 1, pending_students: 1 });
    expect(await studentCounter()).toBe(counter);

    const replay = await post(arun, '/api/students/enrol', full, {}, 'stu-47');
    expect(replay.status).toBe(200);
    expect(replay.replay).toBe('true');
    expect(changed(before, await tableCounts(B()))).toEqual({ audit_log: 1, idempotency_keys: 1, pending_students: 1 });

    // Arun's dashboard shows the request with these fields only.
    const dash = await get(arun, '/api/dashboard/instructor');
    const item = (dash.body.pending as Json[]).find((p) => p.id === id);
    expect(item).toEqual({
      id,
      name: 'Nikhil Raj',
      category: 'learning_licence',
      licence_class: 'LMV',
      requested_at: row!.requested_at,
      payment: { amount_paise: 150000, method: 'upi' },
    });
    expect(JSON.stringify(dash.body.pending)).not.toMatch(/Pays the rest|98471|Near the bus|2003-03-03|APP-2026-778|UPI-778/);

    // Not a student for the office: lists, search and dues do not hold it.
    for (const path of ['/api/students?limit=100', '/api/search?q=Nikhil', '/api/dues']) {
      const res = await get(staff, path);
      expect(res.status, path).toBe(200);
      expect(JSON.stringify(res.body), path).not.toContain('Nikhil Raj');
    }
  });

  it('T-STU-48: the approval is one batch: student, placement, welcome, collection, decided row and audit', async () => {
    const f = form('Arjun Menon', { payment: { amount_paise: 200000, method: 'cash' } });
    const id = await request(f);
    const requestedAt = (await one<{ requested_at: string }>(B(), 'SELECT requested_at FROM pending_students WHERE id = ?1', id))!
      .requested_at;
    const counter = await studentCounter();
    const body = staffForm(f, { name: 'Arjun K Menon', discount_paise: 50000 });

    const noReason = await approve(id, body);
    expect(noReason.status).toBe(400);
    expect(noReason.body.error.code).toBe('VALIDATION');
    expect(noReason.body.error.fields).toHaveProperty('discount_reason');
    expect(await statusOf(B(), id)).toBe('pending');
    expect(await studentCounter()).toBe(counter);

    const ok = await approve(id, { ...body, discount_reason: 'Family discount' }, staff, undefined, 'stu-48');
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    const prefix = (await one<{ code: string }>(B(), 'SELECT code FROM students WHERE id = 1'))!.code.split('-')[0];
    expect(ok.body.student).toMatchObject({ code: `${prefix}-${String(counter + 1).padStart(5, '0')}`, name: 'Arjun K Menon' });
    expect(ok.body.message).toBe('queued');
    expect(ok.body.placement?.group).toEqual({ id: 1, name: 'Pulikkal Boys Dec 2026' });
    const studentId = ok.body.student.id as number;
    const student = await one<Json>(
      B(),
      'SELECT uid, total_fee_paise, discount_paise, instructor_staff_id, created_by_name FROM students WHERE id = ?1',
      studentId,
    );
    // `total_fee_paise` is the fee after the discount (`03` §3.3): 9,500 less 500.
    expect(student).toMatchObject({
      total_fee_paise: 900000,
      discount_paise: 50000,
      instructor_staff_id: null,
      created_by_name: staffName,
    });
    expect((await one<{ n: number }>(B(), 'SELECT COUNT(*) AS n FROM wa_outbox WHERE dedupe_key = ?1', `welcome:${student!.uid}`))!.n).toBe(1);

    // The money Arun took waits as a collection of his, dated when he asked (BR-STU-23).
    expect(ok.body.collection).toMatchObject({ amount_paise: 200000, method: 'cash' });
    expect(
      await one<Json>(B(), 'SELECT instructor_staff_id, amount_paise, method, status, requested_at FROM pending_collections WHERE student_id = ?1', studentId),
    ).toEqual({ instructor_staff_id: 1, amount_paise: 200000, method: 'cash', status: 'pending', requested_at: requestedAt });
    expect(await one<Json>(B(), 'SELECT status, student_id, decided_by_name FROM pending_students WHERE id = ?1', id)).toEqual({
      status: 'approved',
      student_id: studentId,
      decided_by_name: staffName,
    });
    const created = await B()
      .prepare("SELECT summary FROM audit_log WHERE action = 'student.create' AND student_id = ?1")
      .bind(studentId)
      .all<{ summary: string }>();
    expect(created.results).toHaveLength(1);
    expect(created.results[0].summary).toContain('added by Arun');
    expect(created.results[0].summary).toContain('Pulikkal Boys Dec 2026');

    const replay = await approve(id, { ...body, discount_reason: 'Family discount' }, staff, undefined, 'stu-48');
    expect(replay.status).toBe(200);
    expect(replay.replay).toBe('true');
    expect(replay.body).toEqual(ok.body);
    expect(await studentCounter()).toBe(counter + 1);
  });

  it("T-STU-49: the approval asks about a duplicate phone and refuses a fee below the money taken", async () => {
    const twin = form('Rahul Twin', { whatsapp: '9847011201' }); // A01's number
    const twinId = await request(twin);
    const asked = await approve(twinId, staffForm(twin));
    expect(asked.status).toBe(409);
    expect(asked.body.error.code).toBe('CONFIRM_REQUIRED');
    expect(asked.body.error.confirm[0].code).toBe('DUPLICATE_PHONE');
    expect(await statusOf(B(), twinId)).toBe('pending');
    expect((await approve(twinId, staffForm(twin, { confirm: ['DUPLICATE_PHONE'] }))).status).toBe(200);

    const big = form('Big Payer', { payment: { amount_paise: 900000, method: 'cash' } });
    const bigId = await request(big);
    const tooMuch = await approve(bigId, staffForm(big, { discount_paise: 100000, discount_reason: 'Old student' }));
    expect(tooMuch.status).toBe(422);
    expect(tooMuch.body.error.code).toBe('AMOUNT_EXCEEDS_BALANCE');
    expect(await statusOf(B(), bigId)).toBe('pending');
    const saved = await approve(bigId, staffForm(big, { discount_paise: 50000, discount_reason: 'Old student' }));
    expect(saved.status).toBe(200);
    expect(saved.body.collection).toMatchObject({ amount_paise: 900000 });
    const fee = await one<Json>(B(), 'SELECT total_fee_paise AS fee FROM students WHERE id = ?1', saved.body.student.id);
    expect(fee).toEqual({ fee: 900000 });
  });

  it('T-STU-50: rejecting needs a reason, writes the decision and its audit row, and nothing else', async () => {
    const f = form('Reject Me');
    const id = await request(f);
    const keep = await request(form('Keep Waiting'));
    const facts = () =>
      one<Json>(
        B(),
        `SELECT (SELECT COUNT(*) FROM students) AS students, (SELECT COUNT(*) FROM wa_outbox) AS outbox,
                (SELECT COUNT(*) FROM pending_collections) AS collections,
                (SELECT value FROM counters WHERE name = 'student') AS counter`,
      );
    const before = await facts();

    const short = await reject(id, 'abcd');
    expect(short.status).toBe(400);
    expect(short.body.error.fields).toHaveProperty('reason');

    const done = await reject(id, 'Duplicate entry');
    expect(done.status).toBe(200);
    expect(done.body.pending_student).toMatchObject({ status: 'rejected', reject_reason: 'Duplicate entry', decided_by_name: staffName });
    expect(done.body.pending_student.decided_at).toBeTruthy();
    expect(
      (await one<{ n: number }>(B(), "SELECT COUNT(*) AS n FROM audit_log WHERE action = 'student.reject' AND after_json LIKE '%Duplicate entry%'"))!.n,
    ).toBeGreaterThanOrEqual(1);
    expect(await facts()).toEqual(before);

    const again = await reject(id, 'Duplicate entry');
    expect([again.status, again.body.error.code]).toEqual([409, 'WRONG_STATUS']);
    const late = await approve(id, staffForm(f));
    expect([late.status, late.body.error.code]).toEqual([409, 'WRONG_STATUS']);
    expect(await statusOf(B(), keep)).toBe('pending');
  });

  it('T-STU-51: a waiting student is decided once, also when two decisions race', async () => {
    const f1 = form('Once Only');
    const id1 = await request(f1);
    const first = await approve(id1, staffForm(f1));
    const second = await approve(id1, staffForm(f1));
    expect(first.status).toBe(200);
    expect([second.status, second.body.error.code]).toEqual([409, 'WRONG_STATUS']);
    expect((await one<{ n: number }>(B(), "SELECT COUNT(*) AS n FROM students WHERE name = 'Once Only'"))!.n).toBe(1);

    const f2 = form('Race Case');
    const id2 = await request(f2);
    const counter = await studentCounter();
    const welcomes = async () =>
      (await one<{ n: number }>(B(), "SELECT COUNT(*) AS n FROM wa_outbox WHERE dedupe_key LIKE 'welcome:%'"))!.n;
    const welcomesBefore = await welcomes();
    const [x, y] = await Promise.all([approve(id2, staffForm(f2)), reject(id2, 'Changed their mind')]);
    expect([x.status, y.status].sort()).toEqual([200, 409]);
    expect((x.status === 409 ? x : y).body.error.code).toBe('WRONG_STATUS');
    const approvedWon = x.status === 200 ? 1 : 0;
    expect(await statusOf(B(), id2)).toBe(approvedWon ? 'approved' : 'rejected');
    expect(await studentCounter()).toBe(counter + approvedWon);
    expect(await welcomes()).toBe(welcomesBefore + approvedWon);
  });

  it('T-STU-52: the guard triggers allow one decision of a pending row and nothing else', async () => {
    const f = JSON.stringify(form('Guard Row'));
    await B().batch([
      B()
        .prepare(`INSERT INTO pending_students (id, uid, instructor_staff_id, form_json, requested_at) VALUES (990, 'g-pend', 1, ?1, '2026-12-20T04:00:00Z')`)
        .bind(f),
      B()
        .prepare(
          `INSERT INTO pending_students (id, uid, instructor_staff_id, form_json, requested_at, status, decided_at, decided_by_name, student_id)
           VALUES (991, 'g-appr', 1, ?1, '2026-12-20T04:00:00Z', 'approved', '2026-12-20T04:10:00Z', 'Priya', 1)`,
        )
        .bind(f),
      B()
        .prepare(
          `INSERT INTO pending_students (id, uid, instructor_staff_id, form_json, requested_at, status, decided_at, decided_by_name, reject_reason)
           VALUES (992, 'g-rej', 1, ?1, '2026-12-20T04:00:00Z', 'rejected', '2026-12-20T04:10:00Z', 'Priya', 'Duplicate entry')`,
        )
        .bind(f),
    ]);
    const IMMUTABLE = /PENDING_STUDENT_IMMUTABLE/;
    const CHECK = /CHECK constraint failed/;
    const refused: Array<[string, RegExp]> = [
      ["UPDATE pending_students SET form_json = '{}' WHERE id = 990", IMMUTABLE],
      ['UPDATE pending_students SET instructor_staff_id = 2 WHERE id = 990', IMMUTABLE],
      ["UPDATE pending_students SET requested_at = '2026-12-21T00:00:00Z' WHERE id = 990", IMMUTABLE],
      ["UPDATE pending_students SET status = 'approved', decided_at = '2026-12-20T05:00:00Z', decided_by_name = 'Priya' WHERE id = 990", CHECK],
      ["UPDATE pending_students SET status = 'rejected', decided_at = '2026-12-20T05:00:00Z', decided_by_name = 'Priya' WHERE id = 990", CHECK],
      ["UPDATE pending_students SET decided_by_name = 'Someone' WHERE id = 991", IMMUTABLE],
      ["UPDATE pending_students SET status = 'pending', decided_at = NULL, decided_by_name = NULL, student_id = NULL WHERE id = 991", IMMUTABLE],
      ["UPDATE pending_students SET status = 'pending', decided_at = NULL, decided_by_name = NULL, reject_reason = NULL WHERE id = 992", IMMUTABLE],
      ['DELETE FROM pending_students WHERE id = 990', IMMUTABLE],
      ['DELETE FROM pending_students WHERE id = 991', IMMUTABLE],
      ['DELETE FROM pending_students WHERE id = 992', IMMUTABLE],
    ];
    for (const [sqlText, pattern] of refused) {
      await expect(B().prepare(sqlText).run(), sqlText).rejects.toThrow(pattern);
    }
    // The one change allowed: the pending row decided, with its decision columns.
    await B()
      .prepare(
        "UPDATE pending_students SET status = 'rejected', decided_at = '2026-12-20T05:00:00Z', decided_by_name = 'Priya', reject_reason = 'Not joining' WHERE id = 990",
      )
      .run();
    expect(await statusOf(B(), 990)).toBe('rejected');
  });

  it('T-STU-53: deleting a student whole (EP-STU-22) takes its approved row; a rejected row and the audit rows stay', async () => {
    const s = form('Delete Me');
    const sId = await request(s);
    const approved = await approve(sId, staffForm(s));
    expect(approved.status).toBe(200);
    const student = approved.body.student as { id: number; code: string };
    const r = form('Rejected Kept');
    const rId = await request(r);
    expect((await reject(rId, 'Duplicate entry')).status).toBe(200);

    const del = await send(staff, 'DELETE', `/api/students/${student.id}`, { code: student.code, reason: 'Entered twice by mistake' });
    expect(del.status, JSON.stringify(del.body)).toBe(204);
    expect(await one(B(), 'SELECT id FROM students WHERE id = ?1', student.id)).toBeNull();
    expect(await one(B(), 'SELECT id FROM pending_students WHERE id = ?1', sId)).toBeNull();
    expect(await statusOf(B(), rId)).toBe('rejected');
    const actions = await B()
      .prepare("SELECT action FROM audit_log WHERE summary LIKE '%Delete Me%'")
      .all<{ action: string }>();
    expect(actions.results.map((a) => a.action)).toEqual(expect.arrayContaining(['student.request', 'student.create']));
  });

  it('T-ISO-13: each branch lists and decides only its own waiting students', async () => {
    const fp = form('Iso Pulikkal');
    const fb = form('Iso Branch Two');
    const fb2 = form('Iso Branch Other');
    await insertWaiting(B(), 950, 'iso-p', fp);
    await insertWaiting(B2(), 950, 'iso-b', fb);
    await insertWaiting(B2(), 951, 'iso-b2', fb2);

    const uidsOf = async (s: Session) => ((await get(s, '/api/pending-students')).body.items as Json[]).map((i) => i.uid);
    const listA = await uidsOf(staff);
    expect(listA).toContain('iso-p');
    expect(listA).not.toEqual(expect.arrayContaining(['iso-b']));
    expect(listA).not.toContain('iso-b2');
    const listB = await uidsOf(staffB);
    expect(listB).toEqual(expect.arrayContaining(['iso-b', 'iso-b2']));
    expect(listB).not.toContain('iso-p');

    const viaApprove = await approve(951, staffForm(fb2));
    const viaReject = await reject(951, 'Not this branch');
    expect([viaApprove.status, viaApprove.body.error.code, viaReject.status, viaReject.body.error.code]).toEqual([
      404,
      'NOT_FOUND',
      404,
      'NOT_FOUND',
    ]);
    expect(await statusOf(B2(), 951)).toBe('pending');

    const branch2Before = await tableCounts(B2());
    const counter2 = await studentCounter(B2());
    expect((await approve(950, staffForm(fp))).status).toBe(200);
    expect(changed(branch2Before, await tableCounts(B2()))).toEqual({});
    expect(await studentCounter(B2())).toBe(counter2);
    expect(await statusOf(B(), 950)).toBe('approved');
    expect(await statusOf(B2(), 950)).toBe('pending');

    const pendingB = (await get(instructorB, '/api/dashboard/instructor')).body.pending as Json[];
    expect(pendingB.map((p) => p.name)).toEqual(expect.arrayContaining(['Iso Branch Two', 'Iso Branch Other']));
    expect(JSON.stringify(pendingB)).not.toContain('Iso Pulikkal');
  });

  it('T-ROLE-24: EP-STU-23 to 25 answer the Super Admin and staff only', async () => {
    const forms = new Map<number, Json>();
    for (const id of [960, 961, 962, 963, 964]) {
      forms.set(id, form(`Role ${id}`));
      await insertWaiting(B(), id, `role-${id}`, forms.get(id)!);
    }
    expect((await get(owner, '/api/pending-students', P)).status).toBe(200);
    expect((await approve(960, staffForm(forms.get(960)!), owner, P)).status).toBe(200);
    expect((await reject(961, 'Owner says no', owner, P)).status).toBe(200);
    expect((await get(staff, '/api/pending-students')).status).toBe(200);
    expect((await approve(962, staffForm(forms.get(962)!))).status).toBe(200);
    expect((await reject(963, 'Staff says no')).status).toBe(200);

    for (const s of [arun, vehicle]) {
      for (const res of [
        await get(s, '/api/pending-students'),
        await approve(964, staffForm(forms.get(964)!), s),
        await reject(964, 'Not allowed here', s),
      ]) {
        expect([res.status, res.body.error.code]).toEqual([403, 'FORBIDDEN']);
      }
    }
    expect(await statusOf(B(), 964)).toBe('pending');
    const otherBranch = await get(staff, '/api/pending-students', { 'X-Branch': 'branch2' });
    expect([otherBranch.status, otherBranch.body.error.code]).toEqual([403, 'BRANCH_FORBIDDEN']);
    const fromBranch2 = await approve(964, staffForm(forms.get(964)!), staffB);
    expect([fromBranch2.status, fromBranch2.body.error.code]).toEqual([404, 'NOT_FOUND']);
    expect(await statusOf(B(), 964)).toBe('pending');
  });

  it('T-ROLE-25: an instructor reaches every current student, never an archived or past one', async () => {
    const a05 = await get(arun, '/api/students/5');
    const a07 = await get(arun, '/api/students/7');
    expect([a05.status, a07.status]).toEqual([200, 200]);
    expect(a05.body.student).toMatchObject({ classes: null, extra_class_fee_paise: 0 });
    for (const res of [a05, a07]) {
      for (const key of ['notes', 'discount_paise', 'licence_no', 'past', 'money', 'group']) {
        expect(res.body.student).not.toHaveProperty(key);
      }
    }
    // A05 is Licence Only: the request is saved (no NOT_A_LEARNING_STUDENT).
    const collected = await post(arun, '/api/students/5/collect', { amount_paise: 50000, method: 'upi' });
    expect(collected.status, JSON.stringify(collected.body)).toBe(200);
    // A07 was Suresh's: Arun records a class, reduces it with a note, and adds an extra class.
    expect((await post(arun, '/api/students/7/classes', { action: 'complete' })).status).toBe(200);
    expect((await post(arun, '/api/students/7/classes', { action: 'reduce', note: 'Wrong tap by mistake' })).status).toBe(200);
    expect(await one(B(), "SELECT instructor_staff_id FROM class_log WHERE student_id = 7 AND kind = 'reduce' ORDER BY id DESC")).toEqual({
      instructor_staff_id: 1,
    });
    expect((await post(arun, '/api/students/7/extra-classes', { count: 1 })).status).toBe(200);

    const requestsBefore = await tableCounts(B());
    for (const id of [9, 14]) {
      for (const res of [
        await get(arun, `/api/students/${id}`),
        await get(arun, `/api/students/${id}/classes`),
        await post(arun, `/api/students/${id}/collect`, { amount_paise: 10000, method: 'cash' }),
      ]) {
        expect([res.status, res.body.error.code], `A${id}`).toEqual([403, 'FORBIDDEN']);
      }
    }
    expect(changed(requestsBefore, await tableCounts(B()))).toEqual({});
  });

  it('T-FEE-39: requests of two instructors share the cap of the balance', async () => {
    const pwHash = await hashPassword(SAMPLE_PASSWORD);
    await env.DB_CENTRAL.prepare(
      `INSERT OR IGNORE INTO users (id, email, name, role, branch_id, staff_id, active, created_at, username, password_hash, password_set_at)
       VALUES (9, 'instructor.a2@test', 'Suresh', 'instructor', 1, 2, 1, '2026-12-20T04:30:00Z', 'instructor.a2', ?1, '2026-12-20T04:30:00Z')`,
    )
      .bind(pwHash)
      .run();
    await B().prepare('UPDATE staff SET user_id = 9, can_collect_fees = 1 WHERE id = 2').run();
    const suresh = await signInAs('instructor.a2@test');
    const collect = (s: Session, amount_paise: number) => post(s, '/api/students/2/collect', { amount_paise, method: 'cash' });

    expect((await collect(arun, 300000)).status).toBe(200);
    const over = await collect(suresh, 250000);
    expect([over.status, over.body.error.code]).toEqual([422, 'AMOUNT_EXCEEDS_BALANCE']);
    expect((await collect(suresh, 200000)).status).toBe(200);
    expect((await get(arun, '/api/students/2')).body.student).toMatchObject({ pending_collection_paise: 500000, balance_paise: 500000 });

    const requests = await B()
      .prepare("SELECT id FROM pending_collections WHERE student_id = 2 AND status = 'pending' ORDER BY id")
      .all<{ id: number }>();
    expect(requests.results).toHaveLength(2);
    for (const r of requests.results) {
      expect((await post(staff, `/api/pending-collections/${r.id}/approve`)).status).toBe(200);
    }
    const paid = await B()
      .prepare('SELECT collected_by_staff_id, amount_paise FROM payments WHERE student_id = 2 AND collected_by_staff_id IS NOT NULL ORDER BY id')
      .all<{ collected_by_staff_id: number; amount_paise: number }>();
    expect(paid.results).toEqual([
      { collected_by_staff_id: 1, amount_paise: 300000 },
      { collected_by_staff_id: 2, amount_paise: 200000 },
    ]);
    expect((await get(arun, '/api/students/2')).body.student).toMatchObject({ pending_collection_paise: 0, balance_paise: 0 });
  });

  it('T-ROLE-26: taking fees and the three add-student types are on for instructors by default; extra classes stay off', async () => {
    // The data step of migration 0010 on a row whose five switches are 0 (Suresh), next to Arun and Priya.
    await B()
      .prepare(
        'UPDATE staff SET can_collect_fees = 0, can_add_extra_classes = 0, can_add_learning_licence = 0, can_add_learning = 0, can_add_licence_only = 0 WHERE id = 2',
      )
      .run();
    const switches = 'SELECT id, is_instructor, can_collect_fees, can_add_extra_classes, can_add_learning_licence, can_add_learning, can_add_licence_only FROM staff ORDER BY id';
    const before = (await B().prepare(switches).all<Json>()).results;
    const dataStep = env.BRANCH_MIGRATIONS.find((m) => m.name.startsWith('0010'))!.queries.find((q) => q.includes('UPDATE staff'))!;
    await B().prepare(dataStep).run();
    for (const row of (await B().prepare(switches).all<Json>()).results) {
      const old = before.find((r) => r.id === row.id)!;
      if (row.is_instructor === 1) {
        expect(row).toEqual({
          ...old,
          can_collect_fees: 1,
          can_add_learning_licence: 1,
          can_add_learning: 1,
          can_add_licence_only: 1,
        });
      } else {
        expect(row).toEqual(old);
      }
    }
    expect((await one<Json>(B(), 'SELECT can_add_extra_classes FROM staff WHERE id = 2'))!.can_add_extra_classes).toBe(0);

    const ON = { collect_fees: true, add_extra_classes: false, add_students: ['learning_licence', 'learning', 'licence_only'] };
    const OFF = { collect_fees: false, add_extra_classes: false, add_students: [] };
    const newStaff = (name: string, phone: string, is_instructor: boolean) =>
      post(staff, '/api/staff', { name, phone, designation: is_instructor ? 'Instructor' : 'Office staff', is_instructor, monthly_salary_paise: 1500000 });
    const instructor = await newStaff('New Instructor', '9847012345', true);
    expect(instructor.status, JSON.stringify(instructor.body)).toBe(200);
    expect(instructor.body.permissions).toEqual(ON);
    const office = await newStaff('Office Helper', '9847012346', false);
    expect(office.body.permissions).toEqual(OFF);
    const turned = await send(staff, 'PATCH', `/api/staff/${office.body.id}`, { is_instructor: true });
    expect(turned.status, JSON.stringify(turned.body)).toBe(200);
    expect(turned.body.permissions).toEqual(ON);
    const another = await newStaff('Driver Two', '9847012347', false);
    const chosen = await send(owner, 'PATCH', `/api/staff/${another.body.id}`, { is_instructor: true, permissions: { collect_fees: false } }, P);
    expect(chosen.status, JSON.stringify(chosen.body)).toBe(200);
    expect(chosen.body.permissions.collect_fees).toBe(false);

    // Switched off by the Super Admin: the instructor's request is refused and writes nothing.
    expect((await send(owner, 'PATCH', '/api/staff/1', { permissions: { add_students: [] } }, P)).status).toBe(200);
    const before19 = await tableCounts(B());
    const refused = await post(arun, '/api/students/enrol', form('Not Allowed'));
    expect([refused.status, refused.body.error.code]).toEqual([403, 'FORBIDDEN']);
    expect(changed(before19, await tableCounts(B()))).toEqual({});
  });

  it('D-139: an off-and-on by staff keeps the switches; the three audit rows of §6.4; totals of the filter', async () => {
    // Switches: only the Super Admin changes them; turning "Is an instructor" off and on keeps them.
    expect((await send(owner, 'PATCH', '/api/staff/1', { permissions: { add_students: [] } }, P)).status).toBe(200);
    const permRows = async () =>
      (await one<{ n: number }>(B(), "SELECT COUNT(*) AS n FROM audit_log WHERE action = 'staff.permissions'"))!.n;
    const permsBefore = await permRows();
    const asDriver = await send(staff, 'PATCH', '/api/staff/1', { is_instructor: false });
    expect(asDriver.body.permissions).toEqual({ collect_fees: false, add_extra_classes: false, add_students: [] });
    // A staff row that is not an instructor takes no money, whatever it stores (BR-STU-18, SF-2).
    expect((await post(arun, '/api/students/2/collect', { amount_paise: 10000, method: 'cash' })).body.error.code).toBe('FORBIDDEN');
    const back = await send(staff, 'PATCH', '/api/staff/1', { is_instructor: true });
    expect(back.body.permissions.add_students).toEqual([]);
    expect(await permRows()).toBe(permsBefore);
    expect((await post(arun, '/api/students/enrol', form('Still Off'))).body.error.code).toBe('FORBIDDEN');
    const on = { add_students: ['learning_licence', 'learning', 'licence_only'] };
    expect((await send(owner, 'PATCH', '/api/staff/1', { permissions: on }, P)).status).toBe(200);

    // student.request: the type, the money taken, no phone.
    const f = form('Audit Boy', { payment: { amount_paise: 200000, method: 'cash' } });
    const id = await request(f);
    const req = await one<Json>(
      B(),
      "SELECT summary, after_json FROM audit_log WHERE action = 'student.request' AND entity_id = ?1",
      id,
    );
    expect(req!.summary).toBe('Arun added Audit Boy (Learning + Licence) for approval, ₹2,000 taken in cash');
    expect(JSON.parse(req!.after_json)).toEqual({
      category: 'learning_licence',
      licence_class: 'LMV',
      payment_amount_paise: 200000,
      payment_method: 'cash',
    });
    const listed = await get(staff, '/api/pending-students?instructor_staff_id=1', P);
    expect(listed.body.totals.count).toBe(listed.body.items.length);

    // student.create of the approval: the code, the changed fields, the waiting row and the collection uid.
    const ok = await approve(id, staffForm(f, { name: 'Audit Boy K', discount_paise: 50000, discount_reason: 'Family discount' }));
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    const created = await one<Json>(
      B(),
      "SELECT summary, after_json FROM audit_log WHERE action = 'student.create' AND entity_id = ?1",
      ok.body.student.id,
    );
    expect(created!.summary.startsWith(`Approved Audit Boy K (${ok.body.student.code}), added by Arun, in`)).toBe(true);
    expect(JSON.parse(created!.after_json)).toEqual({
      name: 'Audit Boy K',
      discount_paise: 50000,
      discount_reason: 'Family discount',
      pending_student_id: id,
      collection_uid: ok.body.collection.uid,
    });

    // student.reject: the reason in the summary and only the reason in after_json.
    const r = await request(form('Reject Audit'));
    expect((await reject(r, 'Wrong number given')).status).toBe(200);
    const rej = await one<Json>(B(), "SELECT summary, after_json FROM audit_log WHERE action = 'student.reject' AND entity_id = ?1", r);
    expect(rej!.summary).toBe('Rejected Reject Audit, added by Arun: Wrong number given');
    expect(JSON.parse(rej!.after_json)).toEqual({ reason: 'Wrong number given' });

    // EP-PAY-13: oldest first by requested_at (the approval's collection keeps the instructor's time), and
    // totals of the filter.
    const money = await get(staff, '/api/pending-collections?instructor_staff_id=1', P);
    const times = money.body.items.map((c: Json) => c.requested_at);
    expect(times).toEqual([...times].sort());
    expect(money.body.totals.count).toBe(money.body.items.length);
    const nobody = await get(staff, '/api/pending-collections?instructor_staff_id=99', P);
    expect(nobody.body.totals).toEqual({ count: 0, amount_paise: 0 });
  });
});
