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
    await env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM safety_class_groups').run();
    await env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM safety_classes').run();
    await env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM group_members').run();
    await env.DB_BRANCH_PULIKKAL.prepare('DELETE FROM groups').run();
  });

  afterEach(() => {
    resetTestClock();
  });

  const BOYS_LINK = 'https://chat.whatsapp.com/BoysLink901';
  const GIRLS_LINK = 'https://chat.whatsapp.com/GirlsLink902';

  // D-143: groups 901 and 902 have a WhatsApp link; 903 is archived.
  async function seedSafetyGroups() {
    await env.DB_BRANCH_PULIKKAL.prepare(
      `INSERT INTO groups (id, uid, name, gender, start_date, end_date, wa_status, invite_link, archived, created_at, created_by, created_by_name)
       VALUES (901, 'g-901', 'Pulikkal Boys Dec 2026', 'male', '2026-12-01', '2026-12-31', 'manual', '${BOYS_LINK}', 0, '2026-12-01T04:30:00Z', 1, 'Owner'),
              (902, 'g-902', 'Pulikkal Girls Dec 2026', 'female', '2026-12-01', '2026-12-31', 'manual', '${GIRLS_LINK}', 0, '2026-12-01T04:30:00Z', 1, 'Owner'),
              (903, 'g-903', 'Pulikkal Boys Nov 2026', 'male', '2026-11-01', '2026-11-30', 'manual', 'https://chat.whatsapp.com/OldLink903', 1, '2026-11-01T04:30:00Z', 1, 'Owner')`,
    ).run();
  }

  // T-SAF-16 (D-143): no Road Safety message is personal.
  async function expectNoPersonalSafetyRows() {
    const personal = await env.DB_BRANCH_PULIKKAL.prepare(
      `SELECT COUNT(*) AS c FROM wa_outbox
        WHERE template_kind IN ('safety_class_reminder', 'safety_class_changed', 'safety_class_cancelled')
          AND (target_type = 'phone' OR student_id IS NOT NULL)`,
    ).first<{ c: number }>();
    expect(personal?.c).toBe(0);
  }

  async function safetyRows(where: string) {
    const res = await env.DB_BRANCH_PULIKKAL.prepare(
      `SELECT dedupe_key, template_kind, target_type, target, student_id, status, body, expires_at, related_type, related_id
         FROM wa_outbox WHERE ${where} ORDER BY dedupe_key`,
    ).all<{
      dedupe_key: string;
      template_kind: string;
      target_type: string;
      target: string;
      student_id: number | null;
      status: string;
      body: string;
      expires_at: string;
      related_type: string;
      related_id: number;
    }>();
    return res.results;
  }

  async function connectSender() {
    await env.DB_CENTRAL.prepare(
      "UPDATE wa_senders SET status = 'connected', desired = 'idle', paused = 0 WHERE id = 1",
    ).run();
  }

  it('T-SAF-01..13, 16: create with groups, candidates, exclude attended unless include_attended, update+change_stamp+notify, scheduler step 4, attendance & done reopening, copy, cancel; every message goes to a group (D-143)', async () => {
    const staff = await signInAs('staff.a@test', 'web');
    await connectSender();
    await seedSafetyGroups();

    // Create class on 2026-12-22 with reminders [1d before 09:00, 0d before 07:00] inviting students #1 and #2
    // and telling the Boys and Girls groups.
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
        group_ids: [901, 902],
      }),
    });
    const createdJson = (await createRes.json()) as {
      safety_class: {
        id: number;
        status: string;
        counts: { invited: number };
        groups: Array<{ id: number; name: string }>;
      };
      invited: number;
      estimate: { count: number };
    };
    expect(createRes.status, JSON.stringify(createdJson)).toBe(200);
    const classId = createdJson.safety_class.id;
    expect(createdJson.invited).toBe(2);
    expect(createdJson.safety_class.counts.invited).toBe(2);
    // D-143: the ticked groups are the class's groups and each is told at once; nobody is told personally.
    expect(createdJson.safety_class.groups).toEqual([
      { id: 901, name: 'Pulikkal Boys Dec 2026' },
      { id: 902, name: 'Pulikkal Girls Dec 2026' },
    ]);
    expect(createdJson.estimate.count).toBe(2);
    const firstRows = await safetyRows(`dedupe_key LIKE 'safety:${classId}:new:%'`);
    expect(firstRows.map((r) => r.dedupe_key)).toEqual([
      `safety:${classId}:new:g901`,
      `safety:${classId}:new:g902`,
    ]);
    expect(firstRows[0]).toMatchObject({
      template_kind: 'safety_class_reminder',
      target_type: 'group',
      target: BOYS_LINK,
      student_id: null,
      status: 'pending',
      related_type: 'safety_class',
      related_id: classId,
      expires_at: '2026-12-22T04:30:00.000Z',
    });
    expect(firstRows[0]!.body).toContain('എല്ലാവർക്കും നമസ്കാരം,');
    expect(firstRows[0]!.body).toContain('Main Hall');
    await expectNoPersonalSafetyRows();

    // EP-WA-06 lists the messages of the class and names the group of each (`group_name`, D-143).
    const logRes = await SELF.fetch(
      `http://example.com/api/wa/outbox?related_type=safety_class&related_id=${classId}`,
      { headers: authHeaders(staff, { 'X-Branch': 'pulikkal' }) },
    );
    expect(logRes.status).toBe(200);
    const logItems = (
      (await logRes.json()) as {
        items: Array<{ target_type: string; group_name: string | null; student: unknown; manual_link: string | null }>;
      }
    ).items;
    expect(logItems.map((i) => i.group_name).sort()).toEqual([
      'Pulikkal Boys Dec 2026',
      'Pulikkal Girls Dec 2026',
    ]);
    expect(logItems.every((i) => i.target_type === 'group' && i.student === null && i.manual_link === null)).toBe(
      true,
    );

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

    // T-SAF-03: Advance clock to 2026-12-21 10:00 IST (04:30Z) and run scheduler -> queues the index 0 reminder
    // once for each group (D-143), and nothing for the two invited students.
    const dueTime = new Date('2026-12-21T04:30:00.000Z');
    setTestClock(dueTime);
    await runScheduledWaHousekeeping(env, dueTime);
    await runScheduledWaHousekeeping(env, dueTime);

    const detail1 = await SELF.fetch(`http://example.com/api/safety-classes/${classId}`, {
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal' }),
    });
    const d1Json = (await detail1.json()) as {
      reminders_sent: Array<{ index: number; queued: number }>;
    };
    expect(d1Json.reminders_sent[0]!.queued).toBe(2);
    expect(d1Json.reminders_sent[1]!.queued).toBe(0);
    const reminderRows = await safetyRows(`dedupe_key LIKE 'safety:${classId}:0:0:%'`);
    expect(reminderRows.map((r) => r.dedupe_key)).toEqual([
      `safety:${classId}:0:0:g901`,
      `safety:${classId}:0:0:g902`,
    ]);
    expect(reminderRows[1]).toMatchObject({ target_type: 'group', target: GIRLS_LINK, student_id: null });
    await expectNoPersonalSafetyRows();

    // T-SAF-08: Update place with notify: true -> change_stamp increments, the unsent reminders are cancelled,
    // the first messages still waiting take the new place and stay queued (BR-WA-48), and one
    // safety_class_changed is queued for each group.
    const patchRes = await SELF.fetch(`http://example.com/api/safety-classes/${classId}`, {
      method: 'PATCH',
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
      body: JSON.stringify({ place: 'Upstairs Room', start_time: '11:00', notify: true }),
    });
    expect(patchRes.status).toBe(200);
    const patchJson = (await patchRes.json()) as {
      notified: { queued: number; skipped: unknown[] } | null;
    };
    expect(patchJson.notified?.queued).toBe(2);
    expect(patchJson.notified?.skipped).toEqual([]);

    const cancelledOld = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT COUNT(*) AS c FROM wa_outbox WHERE status = 'cancelled' AND template_kind = 'safety_class_reminder'",
    ).first<{ c: number }>();
    expect(cancelledOld?.c).toBe(2);
    const firstAfterEdit = await safetyRows(`dedupe_key LIKE 'safety:${classId}:new:%'`);
    expect(firstAfterEdit.map((r) => r.status)).toEqual(['pending', 'pending']);
    expect(firstAfterEdit[0]!.body).toContain('Upstairs Room');
    expect(firstAfterEdit[0]!.body).not.toContain('Main Hall');
    expect(firstAfterEdit[0]!.expires_at).toBe('2026-12-22T05:30:00.000Z');
    const changedRows = await safetyRows("template_kind = 'safety_class_changed'");
    expect(changedRows.map((r) => r.dedupe_key)).toEqual([
      `safetychg:${classId}:1:g901`,
      `safetychg:${classId}:1:g902`,
    ]);
    await expectNoPersonalSafetyRows();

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
    const copyJson = (await copyRes.json()) as {
      safety_class: { id: number; copied_from_id: number; groups: Array<{ id: number }> };
      invited: number;
    };
    expect(copyJson.invited).toBe(1);
    expect(copyJson.safety_class.copied_from_id).toBe(classId);
    // D-143, BR-SAF-05: the new class takes the source's groups and each is told at once.
    const nextId = copyJson.safety_class.id;
    expect(copyJson.safety_class.groups.map((g) => g.id)).toEqual([901, 902]);
    const nextFirst = await safetyRows(`dedupe_key LIKE 'safety:${nextId}:new:%'`);
    expect(nextFirst.map((r) => r.dedupe_key)).toEqual([
      `safety:${nextId}:new:g901`,
      `safety:${nextId}:new:g902`,
    ]);
    expect(nextFirst[0]).toMatchObject({
      target_type: 'group',
      related_id: nextId,
      expires_at: '2026-12-28T04:30:00.000Z',
    });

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

    // Cancel follow-up class with notify: true -> one safety_class_cancelled for each group (D-143), and its
    // unsent first messages are cancelled.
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
    const cancelledRows = await safetyRows("template_kind = 'safety_class_cancelled'");
    expect(cancelledRows.map((r) => r.dedupe_key)).toEqual([
      `safetycxl:${nextId}:g901`,
      `safetycxl:${nextId}:g902`,
    ]);
    const nextFirstAfter = await safetyRows(`dedupe_key LIKE 'safety:${nextId}:new:%'`);
    expect(nextFirstAfter.map((r) => r.status)).toEqual(['cancelled', 'cancelled']);
    await expectNoPersonalSafetyRows();

    // T-SAF-09: a cancelled class cannot be changed.
    const patchCancelled = await SELF.fetch(`http://example.com/api/safety-classes/${nextId}`, {
      method: 'PATCH',
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal', 'Content-Type': 'application/json' }),
      body: JSON.stringify({ place: 'Anywhere' }),
    });
    expect(patchCancelled.status).toBe(422);
  });

  it('T-SAF-14: the ticked groups are linked and told at once in one batch; an archived or unknown group is ignored; a replay adds nothing; a class that has started tells nobody (D-143)', async () => {
    const staff = await signInAs('staff.a@test', 'web');
    await connectSender();
    await seedSafetyGroups();

    const body = JSON.stringify({
      class_date: '2026-12-21',
      start_time: '09:00',
      reminders: [],
      group_ids: [901, 902, 903, 999],
    });
    const headers = authHeaders(staff, {
      'X-Branch': 'pulikkal',
      'Content-Type': 'application/json',
      'Idempotency-Key': 'saf-14-create',
    });
    const res = await SELF.fetch('http://example.com/api/safety-classes', { method: 'POST', headers, body });
    const json = (await res.json()) as {
      safety_class: { id: number; groups: Array<{ id: number }> };
      estimate: { count: number };
    };
    expect(res.status, JSON.stringify(json)).toBe(200);
    const classId = json.safety_class.id;
    expect(json.safety_class.groups.map((g) => g.id)).toEqual([901, 902]);
    expect(json.estimate.count).toBe(2);

    const links = await env.DB_BRANCH_PULIKKAL.prepare(
      'SELECT group_id FROM safety_class_groups WHERE safety_class_id = ?1 ORDER BY group_id',
    )
      .bind(classId)
      .all<{ group_id: number }>();
    expect(links.results.map((r) => r.group_id)).toEqual([901, 902]);
    const rows = await safetyRows("template_kind = 'safety_class_reminder'");
    expect(rows.map((r) => r.dedupe_key)).toEqual([
      `safety:${classId}:new:g901`,
      `safety:${classId}:new:g902`,
    ]);
    expect(rows[1]).toMatchObject({
      target_type: 'group',
      target: GIRLS_LINK,
      student_id: null,
      related_type: 'safety_class',
      related_id: classId,
      expires_at: '2026-12-21T03:30:00.000Z',
    });
    const audit = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT COUNT(*) AS c FROM audit_log WHERE entity = 'safety_classes' AND entity_id = ?1",
    )
      .bind(classId)
      .first<{ c: number }>();
    expect(audit?.c).toBe(1);

    // The same request again changes nothing.
    const replay = await SELF.fetch('http://example.com/api/safety-classes', { method: 'POST', headers, body });
    expect(replay.status).toBe(200);
    expect(((await replay.json()) as { safety_class: { id: number } }).safety_class.id).toBe(classId);
    expect((await safetyRows("template_kind = 'safety_class_reminder'")).length).toBe(2);

    // A class of today whose start time has passed (the clock is 10:00 IST) is linked and tells nobody.
    const started = await SELF.fetch('http://example.com/api/safety-classes', {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'saf-14-started',
      }),
      body: JSON.stringify({ class_date: '2026-12-20', start_time: '09:00', reminders: [], group_ids: [901] }),
    });
    const startedJson = (await started.json()) as {
      safety_class: { id: number; groups: Array<{ id: number }> };
      estimate: { count: number };
    };
    expect(started.status, JSON.stringify(startedJson)).toBe(200);
    expect(startedJson.safety_class.groups.map((g) => g.id)).toEqual([901]);
    expect(startedJson.estimate.count).toBe(0);
    expect((await safetyRows(`related_id = ${startedJson.safety_class.id}`)).length).toBe(0);
    await expectNoPersonalSafetyRows();
  });

  it('T-SAF-15, T-SAF-11: a group ticked later is linked and told once, with an audit row even when nobody is invited; removing an invitee cancels no message (D-143)', async () => {
    const staff = await signInAs('staff.a@test', 'web');
    await connectSender();
    await seedSafetyGroups();

    const createRes = await SELF.fetch('http://example.com/api/safety-classes', {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'saf-15-create',
      }),
      body: JSON.stringify({
        class_date: '2026-12-22',
        start_time: '10:00',
        reminders: [],
        group_ids: [901],
        student_ids: [1],
      }),
    });
    const classId = ((await createRes.json()) as { safety_class: { id: number } }).safety_class.id;

    const addGirls = (key: string) =>
      SELF.fetch(`http://example.com/api/safety-classes/${classId}/invitees`, {
        method: 'POST',
        headers: authHeaders(staff, {
          'X-Branch': 'pulikkal',
          'Content-Type': 'application/json',
          'Idempotency-Key': key,
        }),
        body: JSON.stringify({ group_ids: [902] }),
      });

    // The Girls group has no member to invite: the link, its first message and the audit row are still written.
    const first = await addGirls('saf-15-add-1');
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({ invited: 0 });
    const links = await env.DB_BRANCH_PULIKKAL.prepare(
      'SELECT group_id FROM safety_class_groups WHERE safety_class_id = ?1 ORDER BY group_id',
    )
      .bind(classId)
      .all<{ group_id: number }>();
    expect(links.results.map((r) => r.group_id)).toEqual([901, 902]);
    expect((await safetyRows(`dedupe_key = 'safety:${classId}:new:g902'`)).length).toBe(1);
    const audit = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT COUNT(*) AS c FROM audit_log WHERE entity = 'safety_classes' AND entity_id = ?1 AND action = 'safety.invitees_added'",
    )
      .bind(classId)
      .first<{ c: number }>();
    expect(audit?.c).toBe(1);

    // The same group again (a new key) adds no message and no audit row.
    const second = await addGirls('saf-15-add-2');
    expect(second.status).toBe(200);
    expect((await safetyRows("template_kind = 'safety_class_reminder'")).length).toBe(2);
    const auditAfter = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT COUNT(*) AS c FROM audit_log WHERE entity = 'safety_classes' AND entity_id = ?1 AND action = 'safety.invitees_added'",
    )
      .bind(classId)
      .first<{ c: number }>();
    expect(auditAfter?.c).toBe(1);

    // A group linked while the message was switched off is told when it is ticked again afterwards.
    await env.DB_BRANCH_PULIKKAL.prepare(
      "UPDATE wa_templates SET enabled = 0 WHERE kind = 'safety_class_reminder'",
    ).run();
    const quietRes = await SELF.fetch('http://example.com/api/safety-classes', {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'saf-15-quiet',
      }),
      body: JSON.stringify({ class_date: '2026-12-23', start_time: '10:00', reminders: [], group_ids: [901] }),
    });
    const quietJson = (await quietRes.json()) as { safety_class: { id: number }; estimate: { count: number } };
    const quietId = quietJson.safety_class.id;
    expect(quietJson.estimate.count).toBe(0);
    expect((await safetyRows(`related_id = ${quietId}`)).length).toBe(0);
    await env.DB_BRANCH_PULIKKAL.prepare(
      "UPDATE wa_templates SET enabled = 1 WHERE kind = 'safety_class_reminder'",
    ).run();
    const retick = await SELF.fetch(`http://example.com/api/safety-classes/${quietId}/invitees`, {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'saf-15-retick',
      }),
      body: JSON.stringify({ group_ids: [901] }),
    });
    expect(retick.status).toBe(200);
    expect((await safetyRows(`related_id = ${quietId}`)).map((r) => r.dedupe_key)).toEqual([
      `safety:${quietId}:new:g901`,
    ]);
    const retickAudit = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT COUNT(*) AS c FROM audit_log WHERE entity = 'safety_classes' AND entity_id = ?1 AND action = 'safety.invitees_added'",
    )
      .bind(quietId)
      .first<{ c: number }>();
    expect(retickAudit?.c).toBe(1);

    // T-SAF-11: removing an invitee leaves the groups' messages waiting.
    const remove = await SELF.fetch(`http://example.com/api/safety-classes/${classId}/invitees/1`, {
      method: 'DELETE',
      headers: authHeaders(staff, { 'X-Branch': 'pulikkal' }),
    });
    expect(remove.status).toBe(204);
    const waiting = await safetyRows(`dedupe_key LIKE 'safety:${classId}:new:%'`);
    expect(waiting.map((r) => r.status)).toEqual(['pending', 'pending']);
  });

  it('T-SAF-04, T-SAF-05: a reminder already due when the group was linked is not sent to it; a reminder goes only to a group that has a link and is not archived (D-143)', async () => {
    const staff = await signInAs('staff.a@test', 'web');
    await connectSender();
    await seedSafetyGroups();
    await env.DB_BRANCH_PULIKKAL.prepare(
      `INSERT INTO groups (id, uid, name, gender, start_date, end_date, wa_status, invite_link, archived, created_at, created_by, created_by_name)
       VALUES (904, 'g-904', 'Pulikkal Girls Nov 2026', 'female', '2026-11-01', '2026-11-30', 'manual', 'https://chat.whatsapp.com/Link904', 0, '2026-11-01T04:30:00Z', 1, 'Owner')`,
    ).run();

    // 08:00 IST on 2026-12-21: a class for 09:00 today whose reminders (yesterday 18:00, today 07:00) are both past.
    setTestClock('2026-12-21T02:30:00.000Z');
    const lateRes = await SELF.fetch('http://example.com/api/safety-classes', {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'saf-04-late',
      }),
      body: JSON.stringify({
        class_date: '2026-12-21',
        start_time: '09:00',
        reminders: [
          { days_before: 1, time: '18:00' },
          { days_before: 0, time: '07:00' },
        ],
        group_ids: [901],
      }),
    });
    const lateId = ((await lateRes.json()) as { safety_class: { id: number } }).safety_class.id;
    const at0805 = new Date('2026-12-21T02:35:00.000Z');
    setTestClock(at0805);
    await runScheduledWaHousekeeping(env, at0805);
    // Only the first message: the two reminders were due before the group was linked.
    expect((await safetyRows(`related_id = ${lateId}`)).map((r) => r.dedupe_key)).toEqual([
      `safety:${lateId}:new:g901`,
    ]);

    // A class for 10:00 with reminders at 08:30 and 10:30, linked at 08:05 to three groups.
    const res = await SELF.fetch('http://example.com/api/safety-classes', {
      method: 'POST',
      headers: authHeaders(staff, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'saf-05-groups',
      }),
      body: JSON.stringify({
        class_date: '2026-12-21',
        start_time: '10:00',
        reminders: [
          { days_before: 0, time: '08:30' },
          { days_before: 0, time: '10:30' },
        ],
        group_ids: [901, 902, 904],
      }),
    });
    const classId = ((await res.json()) as { safety_class: { id: number } }).safety_class.id;
    // Since then the Girls group was archived and group 904 lost its link.
    await env.DB_BRANCH_PULIKKAL.prepare('UPDATE groups SET archived = 1 WHERE id = 902').run();
    await env.DB_BRANCH_PULIKKAL.prepare(
      "UPDATE groups SET wa_status = 'failed', invite_link = NULL WHERE id = 904",
    ).run();

    const at0835 = new Date('2026-12-21T03:05:00.000Z');
    setTestClock(at0835);
    await runScheduledWaHousekeeping(env, at0835);
    const due = await safetyRows(`dedupe_key LIKE 'safety:${classId}:0:%'`);
    expect(due.map((r) => r.dedupe_key)).toEqual([`safety:${classId}:0:0:g901`]);
    expect(due[0]).toMatchObject({ target_type: 'group', target: BOYS_LINK, student_id: null });

    // After the start nothing more is queued, and the 10:30 reminder never is.
    const at1035 = new Date('2026-12-21T05:05:00.000Z');
    setTestClock(at1035);
    await runScheduledWaHousekeeping(env, at1035);
    expect((await safetyRows(`dedupe_key LIKE 'safety:${classId}:0:%'`)).length).toBe(1);
    await expectNoPersonalSafetyRows();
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
