import { env, SELF } from 'cloudflare:test';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

describe('Phase 3 Classes (EP-CLS-01..03, EP-STU-04 total_classes Â· T-CLS-01..15, T-ROLE-05..06)', () => {
  beforeAll(async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    await seedTestDatabases(env);
  });

  beforeEach(() => {
    setTestClock(DEFAULT_TEST_CLOCK);
  });

  afterAll(() => {
    resetTestClock();
  });

  it('T-CLS-01, T-CLS-02, T-CLS-03: class completion role/category/date/range guards', async () => {
    const staffCookie = await signInAs('staff.a@test');
    const arunCookie = await signInAs('instructor.a@test');

    // A05 is Licence Only
    const rA05 = await SELF.fetch('http://localhost/api/students/5/classes', {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'cls-01-a05' }),
      body: JSON.stringify({ action: 'complete' }),
    });
    expect(rA05.status).toBe(422);
    expect(((await rA05.json()) as { error: { code: string } }).error.code).toBe('NOT_A_LEARNING_STUDENT');

    // Archive A01 and try complete
    await SELF.fetch('http://localhost/api/students/1/archive', {
      method: 'POST',
      headers: authHeaders(staffCookie),
      body: JSON.stringify({ reason: 'Moved away for test' }),
    });
    const rA01Arch = await SELF.fetch('http://localhost/api/students/1/classes', {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'cls-01-a01-arch' }),
      body: JSON.stringify({ action: 'complete' }),
    });
    expect(rA01Arch.status).toBe(409);
    expect(((await rA01Arch.json()) as { error: { code: string } }).error.code).toBe('STUDENT_ARCHIVED');

    // Restore A01
    await SELF.fetch('http://localhost/api/students/1/restore', {
      method: 'POST',
      headers: authHeaders(staffCookie),
    });

    // T-CLS-02: Arun completes with no date (today), yesterday, 2 days ago (refused)
    const rArunToday = await SELF.fetch('http://localhost/api/students/1/classes', {
      method: 'POST',
      headers: authHeaders(arunCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'cls-02-arun-1' }),
      body: JSON.stringify({ action: 'complete' }),
    });
    expect(rArunToday.status).toBe(200);
    const d1 = (await rArunToday.json()) as {
      entry: { kind: string; delta: number; class_date: string; instructor: { id: number } | null };
    };
    expect(d1.entry.kind).toBe('class');
    expect(d1.entry.delta).toBe(1);
    expect(d1.entry.class_date).toBe('2026-12-20');
    expect(d1.entry.instructor?.id).toBe(1);

    const rArunYest = await SELF.fetch('http://localhost/api/students/1/classes', {
      method: 'POST',
      headers: authHeaders(arunCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'cls-02-arun-2' }),
      body: JSON.stringify({ action: 'complete', class_date: '2026-12-19' }),
    });
    expect(rArunYest.status).toBe(200);

    const rArunOld = await SELF.fetch('http://localhost/api/students/1/classes', {
      method: 'POST',
      headers: authHeaders(arunCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'cls-02-arun-3' }),
      body: JSON.stringify({ action: 'complete', class_date: '2026-12-18' }),
    });
    expect(rArunOld.status).toBe(400);

    // Instructor cannot mark yesterday for a student enrolled today (enrol_date bound)
    const rTodayStu = await SELF.fetch('http://localhost/api/students', {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'cls-02-today-stu' }),
      body: JSON.stringify({
        category: 'learning_licence',
        name: 'Enrolled Today Student',
        whatsapp: '9847099110',
        gender: 'male',
        dob: '2001-01-01',
        licence_class: 'LMV',
        enrol_date: '2026-12-20',
      }),
    });
    expect(rTodayStu.status).toBe(200);
    const todayStuId = ((await rTodayStu.json()) as { student: { id: number } }).student.id;
    const rArunBeforeEnrol = await SELF.fetch(`http://localhost/api/students/${todayStuId}/classes`, {
      method: 'POST',
      headers: authHeaders(arunCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'cls-02-before-enrol' }),
      body: JSON.stringify({ action: 'complete', class_date: '2026-12-19' }),
    });
    expect(rArunBeforeEnrol.status).toBe(400);

    // Staff completes on enrol_date (2026-12-01) and rejects day before (2026-11-30). D-136: with no instructor
    // chosen the row has none (there is no assigned instructor to default to).
    const rStaffEnrol = await SELF.fetch('http://localhost/api/students/1/classes', {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'cls-02-staff-1' }),
      body: JSON.stringify({ action: 'complete', class_date: '2026-12-01' }),
    });
    expect(rStaffEnrol.status).toBe(200);
    expect(((await rStaffEnrol.json()) as { entry: { instructor: unknown } }).entry.instructor).toBeNull();

    const rStaffBefore = await SELF.fetch('http://localhost/api/students/1/classes', {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'cls-02-staff-2' }),
      body: JSON.stringify({ action: 'complete', class_date: '2026-11-30' }),
    });
    expect(rStaffBefore.status).toBe(400);

    // T-CLS-03: A04 at 25/25 refused by API and by SQL trigger
    const rFull = await SELF.fetch('http://localhost/api/students/4/classes', {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'cls-03-a04' }),
      body: JSON.stringify({ action: 'complete' }),
    });
    expect(rFull.status).toBe(422);
    expect(((await rFull.json()) as { error: { code: string } }).error.code).toBe('CLASS_COUNT_OUT_OF_RANGE');

    await expect(
      env.DB_BRANCH_PULIKKAL.prepare(
        `INSERT INTO class_log (uid, student_id, kind, delta, class_date, instructor_staff_id, created_at, created_by, created_by_name)
         VALUES ('sql-fail', 4, 'class', 1, '2026-12-20', 1, '2026-12-20T04:30:00Z', 1, 'Owner')`,
      ).run(),
    ).rejects.toThrow(/CLASS_COUNT_OUT_OF_RANGE/);
  });

  it('T-CLS-04, T-CLS-05, T-CLS-06: reduce, correct and total_classes validation', async () => {
    const staffCookie = await signInAs('staff.a@test');

    // T-CLS-04: reduce A02 (12/25)
    expect(
      (
        await SELF.fetch('http://localhost/api/students/2/classes', {
          method: 'POST',
          headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'cls-04-1' }),
          body: JSON.stringify({ action: 'reduce' }),
        })
      ).status,
    ).toBe(400);

    expect(
      (
        await SELF.fetch('http://localhost/api/students/2/classes', {
          method: 'POST',
          headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'cls-04-2' }),
          body: JSON.stringify({ action: 'reduce', note: 'abcd' }),
        })
      ).status,
    ).toBe(400);

    const rReduce = await SELF.fetch('http://localhost/api/students/2/classes', {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'cls-04-3' }),
      body: JSON.stringify({ action: 'reduce', note: 'Wrong tap by mistake' }),
    });
    expect(rReduce.status).toBe(200);
    const dReduce = (await rReduce.json()) as {
      entry: { delta: number };
      progress: { completed_classes: number };
    };
    expect(dReduce.entry.delta).toBe(-1);
    expect(dReduce.progress.completed_classes).toBe(11);

    // Reduce A12 at 0 -> 422
    const rA12Zero = await SELF.fetch('http://localhost/api/students/12/classes', {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'cls-04-4' }),
      body: JSON.stringify({ action: 'reduce', note: 'Valid note text' }),
    });
    expect(rA12Zero.status).toBe(422);

    // T-CLS-05: correct A02 +1 then -3 -> 9; +20 -> 422
    const rCorrNeg = await SELF.fetch('http://localhost/api/students/2/classes', {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'cls-05-1' }),
      body: JSON.stringify({ action: 'correct', delta: -3, note: 'Duplicate attendance entries' }),
    });
    expect(rCorrNeg.status).toBe(200);
    expect(
      ((await rCorrNeg.json()) as { progress: { completed_classes: number } }).progress
        .completed_classes,
    ).toBe(8);

    const rCorrOver = await SELF.fetch('http://localhost/api/students/2/classes', {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'cls-05-2' }),
      body: JSON.stringify({ action: 'correct', delta: 20, note: 'Too high correction' }),
    });
    expect(rCorrOver.status).toBe(422);

    // T-CLS-06: EP-STU-04 total_classes
    const rTotOk = await SELF.fetch('http://localhost/api/students/2', {
      method: 'PATCH',
      headers: authHeaders(staffCookie),
      body: JSON.stringify({ total_classes: 30, classes_change_reason: 'Extra 5 hours package' }),
    });
    expect(rTotOk.status).toBe(200);

    const rTotLow = await SELF.fetch('http://localhost/api/students/2', {
      method: 'PATCH',
      headers: authHeaders(staffCookie),
      body: JSON.stringify({ total_classes: 7, classes_change_reason: 'Below completed classes' }),
    });
    expect(rTotLow.status).toBe(422);

    expect(
      (
        await SELF.fetch('http://localhost/api/students/2', {
          method: 'PATCH',
          headers: authHeaders(staffCookie),
          body: JSON.stringify({ total_classes: 101, classes_change_reason: 'Above limit' }),
        })
      ).status,
    ).toBe(400);

    expect(
      (
        await SELF.fetch('http://localhost/api/students/2', {
          method: 'PATCH',
          headers: authHeaders(staffCookie),
          body: JSON.stringify({ total_classes: 28 }),
        })
      ).status,
    ).toBe(400);

    const audit = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT action FROM audit_log WHERE student_id = 2 AND action = 'student.classes_total_change'",
    ).first<{ action: string }>();
    expect(audit?.action).toBe('student.classes_total_change');
  });

  it('T-CLS-07, T-CLS-08, T-CLS-09, T-CLS-10, T-CLS-11, T-CLS-13: confirm, idempotency, labels, completion, triggers, history', async () => {
    const staffCookie = await signInAs('staff.a@test');

    // Dedicated fresh 0/25 learning student for confirm, idempotency, labels and history checks
    // T-CLS-09 counts the labels out of 25, so this student gets 25 road and no ground classes (D-147).
    await env.DB_BRANCH_PULIKKAL.prepare("UPDATE settings SET value_json = ?1 WHERE key = 'class_defaults'")
      .bind(JSON.stringify({ road_classes: 25, ground_classes: 0, hours_per_class: 4 }))
      .run();
    const rFresh = await SELF.fetch('http://localhost/api/students', {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'cls-fresh-3' }),
      body: JSON.stringify({
        category: 'learning',
        name: 'Progress Test Student',
        whatsapp: '9847099113',
        gender: 'male',
        dob: '2001-03-10',
        licence_class: 'LMV',
        enrol_date: '2026-12-20',
      }),
    });
    expect(rFresh.status).toBe(200);
    const freshId = ((await rFresh.json()) as { student: { id: number } }).student.id;

    // T-CLS-07 & T-CLS-08: missing key -> 400; first complete -> 200; replay -> Idempotent-Replay: true
    const rNoKey = await SELF.fetch(`http://localhost/api/students/${freshId}/classes`, {
      method: 'POST',
      headers: authHeaders(staffCookie),
      body: JSON.stringify({ action: 'complete' }),
    });
    expect(rNoKey.status).toBe(400);

    const rFirst = await SELF.fetch(`http://localhost/api/students/${freshId}/classes`, {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'cls-08-key' }),
      body: JSON.stringify({ action: 'complete' }),
    });
    expect(rFirst.status).toBe(200);
    const body1 = await rFirst.json();

    const rReplay = await SELF.fetch(`http://localhost/api/students/${freshId}/classes`, {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'cls-08-key' }),
      body: JSON.stringify({ action: 'complete' }),
    });
    expect(rReplay.status).toBe(200);
    expect(rReplay.headers.get('Idempotent-Replay')).toBe('true');
    expect(await rReplay.json()).toEqual(body1);

    // Same day without confirm -> 409 CONFIRM_REQUIRED
    const rSameDay = await SELF.fetch(`http://localhost/api/students/${freshId}/classes`, {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'cls-07-1' }),
      body: JSON.stringify({ action: 'complete' }),
    });
    expect(rSameDay.status).toBe(409);
    const sameErr = (await rSameDay.json()) as { error: { confirm?: { code: string }[] } };
    expect(sameErr.error.confirm?.[0]?.code).toBe('SAME_DAY_CLASS');

    const rConfirmed = await SELF.fetch(`http://localhost/api/students/${freshId}/classes`, {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'cls-07-2' }),
      body: JSON.stringify({ action: 'complete', confirm: ['SAME_DAY_CLASS'] }),
    });
    expect(rConfirmed.status).toBe(200);

    // T-CLS-10: A03 at 24/25 -> complete -> completed_course + audit row + 0 outbox
    const rComp = await SELF.fetch('http://localhost/api/students/3/classes', {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'cls-10-a03' }),
      body: JSON.stringify({ action: 'complete' }),
    });
    expect(rComp.status).toBe(200);
    const compBody = (await rComp.json()) as { completed_course: boolean; progress: { class_status: string } };
    expect(compBody.completed_course).toBe(true);
    expect(compBody.progress.class_status).toBe('completed');

    const compAudit = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT action FROM audit_log WHERE student_id = 3 AND action = 'class.course_completed'",
    ).first<{ action: string }>();
    expect(compAudit?.action).toBe('class.course_completed');

    // T-CLS-09 progress labels: fresh student at 2/25 -> advance to 19 (in_progress) then 20 (almost, 80 hours)
    for (let i = 0; i < 17; i += 1) {
      await SELF.fetch(`http://localhost/api/students/${freshId}/classes`, {
        method: 'POST',
        headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': `cls-09-inc-${i}` }),
        body: JSON.stringify({ action: 'complete', confirm: ['SAME_DAY_CLASS'] }),
      });
    }
    const r19 = await SELF.fetch(`http://localhost/api/students/${freshId}/classes`, {
      headers: authHeaders(staffCookie),
    });
    expect(
      ((await r19.json()) as { progress: { class_status: string; completed_classes: number } }).progress,
    ).toMatchObject({ completed_classes: 19, class_status: 'in_progress' });

    const r20 = await SELF.fetch(`http://localhost/api/students/${freshId}/classes`, {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'cls-09-inc-20' }),
      body: JSON.stringify({ action: 'complete', confirm: ['SAME_DAY_CLASS'] }),
    });
    const d20 = (await r20.json()) as {
      progress: { class_status: string; completed_classes: number; hours_per_class: number };
    };
    expect(d20.progress.class_status).toBe('almost');
    expect(d20.progress.completed_classes * d20.progress.hours_per_class).toBe(80);

    // T-CLS-13: newest first with count_after
    const hist = (await (
      await SELF.fetch(`http://localhost/api/students/${freshId}/classes`, {
        headers: authHeaders(staffCookie),
      })
    ).json()) as { items: { id: number; count_after: number }[] };
    expect(hist.items[0].count_after).toBe(20);
    expect(hist.items[0].id).toBeGreaterThan(hist.items[1].id);

    // T-CLS-11: SQL UPDATE and DELETE rejected
    await expect(
      env.DB_BRANCH_PULIKKAL.prepare('UPDATE class_log SET delta = 2 WHERE id = 1').run(),
    ).rejects.toThrow(/CLASS_LOG_IMMUTABLE/);
    await expect(
      env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM class_log WHERE id = 1').run(),
    ).rejects.toThrow(/CLASS_LOG_IMMUTABLE/);
  });

  it('T-CLS-12: 200 random complete/reduce/correct calls keep completed_classes equal to SUM(delta)', async () => {
    const staffCookie = await signInAs('staff.a@test');
    const targets = [1, 2, 7, 10, 12];
    for (let i = 0; i < 200; i += 1) {
      const sid = targets[(i * 7 + 3) % targets.length];
      const mod = i % 7;
      const body =
        mod === 4
          ? { action: 'reduce', note: 'Random sequence reduce' }
          : mod === 6
            ? { action: 'correct', delta: i % 2 === 0 ? 1 : -1, note: 'Random sequence adjust' }
            : { action: 'complete', confirm: ['SAME_DAY_CLASS'] };
      await SELF.fetch(`http://localhost/api/students/${sid}/classes`, {
        method: 'POST',
        headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': `cls-12-${i}` }),
        body: JSON.stringify(body),
      });
    }
    const mismatch = await env.DB_BRANCH_PULIKKAL.prepare(
      `SELECT s.id
         FROM students s
         LEFT JOIN (SELECT student_id, COALESCE(SUM(delta), 0) AS total FROM class_log GROUP BY student_id) c
           ON c.student_id = s.id
        WHERE s.completed_classes <> COALESCE(c.total, 0)`,
    ).all();
    expect(mismatch.results).toEqual([]);
  });

  it('T-CLS-14, T-CLS-15, T-ROLE-05, T-ROLE-06: extra classes, instructor limits, learning past flip', async () => {
    const staffCookie = await signInAs('staff.a@test');
    const arunCookie = await signInAs('instructor.a@test');
    const ownerCookie = await signInAs('owner@test');

    // T-ROLE-06: Arun cannot correct. T-ROLE-05 (D-136): Arun marks a class for A07 (Suresh recorded), saved
    // with his own staff ID; A14 (past) is FORBIDDEN with no row.
    expect(
      (
        await SELF.fetch('http://localhost/api/students/1/classes', {
          method: 'POST',
          headers: authHeaders(arunCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'role-05-1' }),
          body: JSON.stringify({ action: 'correct', delta: 1, note: 'Not allowed' }),
        })
      ).status,
    ).toBe(403);
    const rA07 = await SELF.fetch('http://localhost/api/students/7/classes', {
      method: 'POST',
      headers: authHeaders(arunCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'role-05-2' }),
      body: JSON.stringify({ action: 'complete' }),
    });
    expect(rA07.status).toBe(200);
    expect(((await rA07.json()) as { entry: { instructor: { id: number } | null } }).entry.instructor?.id).toBe(1);
    const a14Before = await env.DB_BRANCH_PULIKKAL.prepare('SELECT COUNT(*) AS n FROM class_log WHERE student_id = 14')
      .first<{ n: number }>();
    expect(
      (
        await SELF.fetch('http://localhost/api/students/14/classes', {
          method: 'POST',
          headers: authHeaders(arunCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'role-05-3' }),
          body: JSON.stringify({ action: 'complete' }),
        })
      ).status,
    ).toBe(403);
    const a14After = await env.DB_BRANCH_PULIKKAL.prepare('SELECT COUNT(*) AS n FROM class_log WHERE student_id = 14')
      .first<{ n: number }>();
    expect(a14After?.n).toBe(a14Before?.n);

    // T-ROLE-06: Arun cannot type fee_per_class_paise or call EP-CLS-03 with switch off
    expect(
      (
        await SELF.fetch('http://localhost/api/students/4/extra-classes', {
          method: 'POST',
          headers: authHeaders(arunCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'role-06-1' }),
          body: JSON.stringify({ count: 1, fee_per_class_paise: 10000 }),
        })
      ).status,
    ).toBe(403);

    await SELF.fetch('http://localhost/api/staff/1', {
      method: 'PATCH',
      headers: authHeaders(ownerCookie, { 'Content-Type': 'application/json', 'X-Branch': 'pulikkal' }),
      body: JSON.stringify({ permissions: { add_extra_classes: false } }),
    });
    expect(
      (
        await SELF.fetch('http://localhost/api/students/4/extra-classes', {
          method: 'POST',
          headers: authHeaders(arunCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'role-06-off' }),
          body: JSON.stringify({ count: 1 }),
        })
      ).status,
    ).toBe(403);
    await SELF.fetch('http://localhost/api/staff/1', {
      method: 'PATCH',
      headers: authHeaders(ownerCookie, { 'Content-Type': 'application/json', 'X-Branch': 'pulikkal' }),
      body: JSON.stringify({ permissions: { add_extra_classes: true } }),
    });

    // T-CLS-14 on A04 (LMV â‚¹500/class, 25/25, fee 9,500, paid 4,000)
    const rStaff2 = await SELF.fetch('http://localhost/api/students/4/extra-classes', {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'cls-14-1' }),
      body: JSON.stringify({ count: 2 }),
    });
    expect(rStaff2.status).toBe(200);
    const dStaff2 = (await rStaff2.json()) as {
      progress: { total_classes: number };
      added_fee_paise: number;
      balance_paise: number;
      total_fee_paise?: number;
    };
    expect(dStaff2.progress.total_classes).toBe(27);
    expect(dStaff2.added_fee_paise).toBe(100000);
    expect(dStaff2.balance_paise).toBe(650000);
    expect(dStaff2.total_fee_paise).toBe(1050000);

    const rArun1 = await SELF.fetch('http://localhost/api/students/4/extra-classes', {
      method: 'POST',
      headers: authHeaders(arunCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'cls-14-2' }),
      body: JSON.stringify({ count: 1 }),
    });
    expect(rArun1.status).toBe(200);
    const dArun1 = (await rArun1.json()) as {
      progress: { total_classes: number };
      total_fee_paise?: number;
    };
    expect(dArun1.progress.total_classes).toBe(28);
    expect(dArun1.total_fee_paise).toBeUndefined();

    // Free extra class by staff
    const rFree = await SELF.fetch('http://localhost/api/students/4/extra-classes', {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'cls-14-3' }),
      body: JSON.stringify({ count: 1, fee_per_class_paise: 0 }),
    });
    expect(rFree.status).toBe(200);
    expect(((await rFree.json()) as { total_fee_paise: number }).total_fee_paise).toBe(1100000);

    // 21 -> 400 VALIDATION
    expect(
      (
        await SELF.fetch('http://localhost/api/students/4/extra-classes', {
          method: 'POST',
          headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'cls-14-4' }),
          body: JSON.stringify({ count: 21 }),
        })
      ).status,
    ).toBe(400);

    // Raise to 95 then +6 -> 422 CLASS_COUNT_OUT_OF_RANGE
    await SELF.fetch('http://localhost/api/students/4', {
      method: 'PATCH',
      headers: authHeaders(staffCookie),
      body: JSON.stringify({ total_classes: 95, classes_change_reason: 'Test cap at 100' }),
    });
    const rCap = await SELF.fetch('http://localhost/api/students/4/extra-classes', {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'cls-14-5' }),
      body: JSON.stringify({ count: 6 }),
    });
    expect(rCap.status).toBe(422);

    // T-CLS-15: A13 learning 0/25 -> complete 25 times -> past -> add 1 extra -> current again
    for (let i = 0; i < 25; i += 1) {
      const res = await SELF.fetch('http://localhost/api/students/13/classes', {
        method: 'POST',
        headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': `cls-15-${i}` }),
        body: JSON.stringify({ action: 'complete', confirm: ['SAME_DAY_CLASS'] }),
      });
      expect(res.status).toBe(200);
    }
    const a13Past = (await (
      await SELF.fetch('http://localhost/api/students/13', { headers: authHeaders(staffCookie) })
    ).json()) as { student: { past: boolean } };
    expect(a13Past.student.past).toBe(true);

    await SELF.fetch('http://localhost/api/students/13/extra-classes', {
      method: 'POST',
      headers: authHeaders(staffCookie, { 'Content-Type': 'application/json', 'Idempotency-Key': 'cls-15-extra' }),
      body: JSON.stringify({ count: 1 }),
    });
    const a13Current = (await (
      await SELF.fetch('http://localhost/api/students/13', { headers: authHeaders(staffCookie) })
    ).json()) as { student: { past: boolean; classes: { total_classes: number }; money: { total_fee_paise: number } } };
    expect(a13Current.student.past).toBe(false);
    expect(a13Current.student.classes.total_classes).toBe(26);
    expect(a13Current.student.money.total_fee_paise).toBe(700000);
  });
});
