import { SELF, env } from 'cloudflare:test';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { runScheduledWaHousekeeping } from '../../src/wa/scheduler';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

describe('Phase 5 Road Safety Class & D-105/D-106 Test Dates (T-SAF-01..13, T-STU-31..35, T-DSH-15)', () => {
  beforeAll(async () => {
    await seedTestDatabases(env);
  });

  beforeEach(async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    await env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM wa_outbox').run();
    await env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM safety_class_attendance').run();
    await env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM safety_classes').run();
    await env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM group_members').run();
    await env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM groups').run();
  });

  afterEach(() => {
    resetTestClock();
  });

  it('T-SAF-01..13: create, candidates, exclude attended unless include_attended, update+change_stamp+notify, scheduler step 4, attendance & done reopening, copy, cancel', async () => {
    const staff = await signInAs('staff.a@test', 'web');
    await env.DB_CENTRAL.prepare(
      "UPDATE wa_senders SET status = 'connected', desired = 'idle', paused = 0 WHERE id = 1",
    ).run();

    // Create class on 2026-12-22 with reminders [1d before 09:00, 0d before 07:00] inviting students #1 and #2.
    const createRes = await SELF.fetch('http://example.com/api/safety-classes', {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'saf-create-1',
      }),
      body: JSON.stringify({
        name: 'December Road Safety',
        class_date: '2026-12-22',
        start_time: '10:00',
        place: 'Main Hall',
        reminders: [
          { days_before: 1, time: '09:00' },
          { days_before: 0, time: '07:00' },
        ],
        student_ids: [1, 2],
      }),
    });
    const createdJson = (await createRes.json()) as {
      safety_class: { id: number; status: string; counts: { invited: number } };
      invited: number;
    };
    expect(createRes.status, JSON.stringify(createdJson)).toBe(200);
    const classId = createdJson.safety_class.id;
    expect(createdJson.invited).toBe(2);
    expect(createdJson.safety_class.counts.invited).toBe(2);

    // T-SAF-06: Attendance before class_date fails with ATTENDANCE_TOO_EARLY.
    const earlyAtt = await SELF.fetch(`http://example.com/api/safety-classes/${classId}/attendance`, {
      method: 'PUT',
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
      body: JSON.stringify({ marks: [{ student_id: 1, status: 'present' }] }),
    });
    expect(earlyAtt.status).toBe(422);
    expect(((await earlyAtt.json()) as { error: { code: string } }).error.code).toBe(
      'ATTENDANCE_TOO_EARLY',
    );

    // T-SAF-03/04: Advance clock to 2026-12-21 10:00 IST (04:30Z) and run scheduler -> queues index 0 reminder for #1 and #2.
    const dueTime = new Date('2026-12-21T04:30:00.000Z');
    setTestClock(dueTime);
    await runScheduledWaHousekeeping(env, dueTime);

    const detail1 = await SELF.fetch(`http://example.com/api/safety-classes/${classId}`, {
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal' }),
    });
    const d1Json = (await detail1.json()) as {
      reminders_sent: Array<{ index: number; queued: number }>;
    };
    expect(d1Json.reminders_sent[0]!.queued).toBe(2);
    expect(d1Json.reminders_sent[1]!.queued).toBe(0);

    // T-SAF-05: Update place with notify: true -> change_stamp increments, old pending reminders cancelled, safety_class_changed queued!
    const patchRes = await SELF.fetch(`http://example.com/api/safety-classes/${classId}`, {
      method: 'PATCH',
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
      body: JSON.stringify({ place: 'Upstairs Room', notify: true }),
    });
    expect(patchRes.status).toBe(200);
    const patchJson = (await patchRes.json()) as { notified: { queued: number } | null };
    expect(patchJson.notified?.queued).toBe(2);

    const cancelledOld = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT COUNT(*) AS c FROM wa_outbox WHERE status = 'cancelled' AND template_kind = 'safety_class_reminder'",
    ).first<{ c: number }>();
    expect(cancelledOld?.c).toBe(2);

    // Check candidates API (`EP-SAF-10`).
    const candRes = await SELF.fetch('http://example.com/api/safety-classes/candidates?q=Rahul', {
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal' }),
    });
    expect(candRes.status).toBe(200);
    const candItems = ((await candRes.json()) as { items: Array<{ id: number; attended_on: string | null }> }).items;
    expect(candItems[0]!.id).toBe(1);
    expect(candItems[0]!.attended_on).toBeNull();

    // T-SAF-06..09: Advance clock to class_date (2026-12-22 12:00 IST) -> mark #1 present, #2 absent -> class becomes `done`!
    setTestClock('2026-12-22T06:30:00.000Z');
    const attRes = await SELF.fetch(`http://example.com/api/safety-classes/${classId}/attendance`, {
      method: 'PUT',
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        marks: [
          { student_id: 1, status: 'present' },
          { student_id: 2, status: 'absent' },
        ],
      }),
    });
    expect(attRes.status).toBe(200);
    expect(((await attRes.json()) as { safety_class: { status: string } }).safety_class.status).toBe('done');

    // Marked invitee cannot be removed (`INVITEE_MARKED`, BR-SAF-09).
    const removeMarked = await SELF.fetch(
      `http://example.com/api/safety-classes/${classId}/invitees/1`,
      { method: 'DELETE', headers: authHeaders(staff, { 'X-Branch': 'pulikkal' }) },
    );
    expect(removeMarked.status).toBe(422);
    expect(((await removeMarked.json()) as { error: { code: string } }).error.code).toBe(
      'INVITEE_MARKED',
    );

    // T-SAF-10: Create next class from done class -> copies #2 (absent), skips #1 (present).
    const copyRes = await SELF.fetch(`http://example.com/api/safety-classes/${classId}/copy`, {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'saf-copy-1',
      }),
      body: JSON.stringify({ class_date: '2026-12-28', start_time: '10:00' }),
    });
    expect(copyRes.status).toBe(200);
    const copyJson = (await copyRes.json()) as { safety_class: { id: number; copied_from_id: number }; invited: number };
    expect(copyJson.invited).toBe(1);
    expect(copyJson.safety_class.copied_from_id).toBe(classId);

    // Try adding #1 without include_attended -> left_out as `attended`; with include_attended=true -> invited!
    const invSkip = await SELF.fetch(
      `http://example.com/api/safety-classes/${copyJson.safety_class.id}/invitees`,
      {
        method: 'POST',
        headers: authHeaders(staff, {
          'X-Branch': 'pulikkal',
          'Content-Type': 'application/json',
          'Idempotency-Key': 'saf-inv-skip',
        }),
        body: JSON.stringify({ student_ids: [1] }),
      },
    );
    expect(await invSkip.json()).toMatchObject({ invited: 0, left_out: [{ reason: 'attended' }] });

    const invForce = await SELF.fetch(
      `http://example.com/api/safety-classes/${copyJson.safety_class.id}/invitees`,
      {
        method: 'POST',
        headers: authHeaders(staff, {
          'X-Branch': 'pulikkal',
          'Content-Type': 'application/json',
          'Idempotency-Key': 'saf-inv-force',
        }),
        body: JSON.stringify({ student_ids: [1], include_attended: true }),
      },
    );
    expect(await invForce.json()).toMatchObject({ invited: 1, left_out: [] });

    // Cancel follow-up class with notify: true -> queues safety_class_cancelled to invited students (#1, #2).
    const cancelRes = await SELF.fetch(
      `http://example.com/api/safety-classes/${copyJson.safety_class.id}/cancel`,
      {
        method: 'POST',
        headers: authHeaders(staff, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
        body: JSON.stringify({ notify: true }),
      },
    );
    expect(cancelRes.status).toBe(200);
    const cancelJson = (await cancelRes.json()) as {
      safety_class: { status: string };
      notified: { queued: number } | null;
    };
    expect(cancelJson.safety_class.status).toBe('cancelled');
    expect(cancelJson.notified?.queued).toBe(2);
  });

  it('T-STU-31..35 & T-DSH-15: dob rules, APP_NO_REQUIRED, EP-STU-21 learners_test_date stage transitions, and learners dashboard tests queue', async () => {
    const staff = await signInAs('staff.a@test', 'web');
    const instructor = await signInAs('instructor.a@test', 'web');

    // Removing existing dob on #1 via PATCH returns VALIDATION (`dob` cannot be cleared once set).
    const clearDob = await SELF.fetch('http://example.com/api/students/1', {
      method: 'PATCH',
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
      body: JSON.stringify({ dob: null }),
    });
    expect(clearDob.status).toBe(400);

    // #11 has licence_app_no = null. Attempting stage=learners_passed without app no returns APP_NO_REQUIRED!
    const needApp = await SELF.fetch('http://example.com/api/students/11', {
      method: 'PATCH',
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
      body: JSON.stringify({ stage: 'learners_passed', learners_passed_on: '2026-12-10' }),
    });
    expect(needApp.status).toBe(422);
    expect(((await needApp.json()) as { error: { code: string } }).error.code).toBe(
      'APP_NO_REQUIRED',
    );

    // Adding #16 (instructor 1, learning_licence after creating one with no app no) -> EP-STU-18 fails with APP_NO_REQUIRED.
    await env.DB_BRANCH_PULIKKAL.prepare(
      `INSERT OR IGNORE INTO students (id, uid, code, category, name, whatsapp, gender, dob, licence_class, licence_app_no, stage, enrol_date, instructor_staff_id, total_fee_paise, discount_paise, total_classes, hours_per_class, status, created_at, created_by, created_by_name, updated_at)
       VALUES (99, 'stu-99', 'PLK-00099', 'learning_licence', 'Test NoApp', '9847099099', 'male', '2001-01-01', 'LMV', NULL, 'enrolled', '2026-12-10', 1, 1000000, 0, 25, 4, 'active', '2026-12-10T04:00:00Z', 1, 'Owner', '2026-12-10T04:00:00Z')`,
    ).run();

    const instrFail = await SELF.fetch('http://example.com/api/students/99/stage', {
      method: 'POST',
      headers: authHeaders(instructor, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
      body: JSON.stringify({ stage: 'learners_passed', passed_on: '2026-12-15' }),
    });
    expect(instrFail.status).toBe(422);
    expect(((await instrFail.json()) as { error: { code: string } }).error.code).toBe(
      'APP_NO_REQUIRED',
    );

    // T-STU-34: EP-STU-21 sets learners_test_date for #1 (app no OK -> stage becomes learners_applied), skips #99 (no_app_no) & #13 (no_licence).
    const setLt = await SELF.fetch('http://example.com/api/students/learners-test-date', {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'lt-set-1',
      }),
      body: JSON.stringify({ student_ids: [1, 99, 13], learners_test_date: '2026-12-25' }),
    });
    expect(setLt.status).toBe(200);
    expect(await setLt.json()).toMatchObject({
      updated: 1,
      skipped: expect.arrayContaining([
        expect.objectContaining({ reason: 'no_app_no' }),
        expect.objectContaining({ reason: 'no_licence' }),
      ]),
    });

    // T-DSH-15: dashboard lists #1 under `tests.learners`.
    const dashRes = await SELF.fetch('http://example.com/api/dashboard', {
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal' }),
    });
    const dashJson = (await dashRes.json()) as {
      tests: { learners: Array<{ id: number }>; driving: Array<{ id: number }> };
    };
    expect(dashJson.tests.learners.some((t) => t.id === 1)).toBe(true);

    // Clearing learners_test_date moves stage back from learners_applied -> enrolled.
    const clearLt = await SELF.fetch('http://example.com/api/students/learners-test-date', {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'lt-clear-1',
      }),
      body: JSON.stringify({ student_ids: [1], learners_test_date: null }),
    });
    expect(clearLt.status).toBe(200);
    const s1 = await env.DB_BRANCH_PULIKKAL.prepare('SELECT stage FROM students WHERE id = 1').first<{ stage: string }>();
    expect(s1?.stage).toBe('enrolled');
  });
});
