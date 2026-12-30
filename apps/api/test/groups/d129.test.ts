import { SELF, env } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { countGroupToAdd } from '../../src/modules/dashboard/alerts.service';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

// P5-T28, stage B16 part 1 (D-129): T-GRP-39 to 51 and 53, the changed T-GRP-20, T-GRP-25, T-DSH-12, and the
// ended add job of "Bring in" (the same rule as T-GRP-56). Every test starts from the seed of docs/13 section 2;
// the Workers pool rolls the storage back after each test, and `beforeEach` checks that it did.

const SEED_AT = '2026-12-20T04:30:00Z';
const TODAY = '2026-12-20';
const YESTERDAY_AT = '2026-12-19T04:30:00Z';
const B = () => env.DB_BRANCH_PULIKKAL;

type Session = { cookie?: string; token?: string };

interface ApiError {
  error: {
    code: string;
    message: string;
    confirm?: Array<{ code: string; data?: { students: Array<{ id: number; name: string }> } }>;
  };
}

interface Ref {
  id: number;
  code: string;
  name: string;
  whatsapp: string;
}

let keyCounter = 0;

async function call<T = unknown>(
  session: Session,
  method: string,
  path: string,
  body?: unknown,
  opts: { branch?: string; idem?: string } = {},
): Promise<{ status: number; json: T; headers: Headers }> {
  const res = await SELF.fetch(`http://example.com${path}`, {
    method,
    headers: authHeaders(session, {
      'X-Branch': opts.branch ?? 'pulikkal',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      'Idempotency-Key': opts.idem ?? `d129-${(keyCounter += 1)}`,
    }),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, json: (text ? JSON.parse(text) : null) as T, headers: res.headers };
}

async function count(db: D1Database, sql: string): Promise<number> {
  return (await db.prepare(sql).first<{ c: number }>())!.c;
}

async function snapshot(db: D1Database = B()) {
  return {
    members: await count(db, 'SELECT COUNT(*) AS c FROM group_members'),
    outbox: await count(db, 'SELECT COUNT(*) AS c FROM wa_outbox'),
    audit: await count(db, 'SELECT COUNT(*) AS c FROM audit_log'),
  };
}

/** The sender's daily direct adds (0 = the link is the path) and a clean count of today. */
async function setSender(addsPerDay: number): Promise<void> {
  await env.DB_CENTRAL.prepare(
    `UPDATE wa_senders
        SET status = 'connected', paused = 0, paused_reason = NULL, consecutive_failures = 0,
            autopause_failures = 5, adds_per_day = ?1
      WHERE id = 1`,
  )
    .bind(addsPerDay)
    .run();
  await env.DB_CENTRAL.prepare('DELETE FROM wa_send_counts WHERE sender_id = 1').run();
}

/** Empties the seed's groups and makes the December Boys (id 1) and Girls (id 2) groups, both with a link. */
async function resetGroups(status: 'manual' | 'ready' = 'manual'): Promise<{ boys: number; girls: number }> {
  await B().batch([
    B().prepare('DELETE FROM wa_outbox'),
    B().prepare('DELETE FROM group_members'),
    B().prepare('DELETE FROM groups'),
    B()
      .prepare(
        `INSERT INTO groups (id, uid, name, gender, start_date, end_date, wa_status, invite_link, created_at, created_by, created_by_name)
         VALUES (1, 'T-grp-1', 'Pulikkal Boys Dec 2026', 'male', '2026-12-01', '2026-12-31', ?1, 'https://chat.whatsapp.com/BOYSDEC', ?2, 1, 'Owner')`,
      )
      .bind(status, SEED_AT),
    B()
      .prepare(
        `INSERT INTO groups (id, uid, name, gender, start_date, end_date, wa_status, invite_link, created_at, created_by, created_by_name)
         VALUES (2, 'T-grp-2', 'Pulikkal Girls Dec 2026', 'female', '2026-12-01', '2026-12-31', ?1, 'https://chat.whatsapp.com/GIRLSDEC', ?2, 1, 'Owner')`,
      )
      .bind(status, SEED_AT),
  ]);
  return { boys: 1, girls: 2 };
}

async function addGroup(
  id: number,
  gender: 'male' | 'female',
  waStatus: string,
  archived: 0 | 1,
  link: string | null,
): Promise<void> {
  await B()
    .prepare(
      `INSERT INTO groups (id, uid, name, gender, start_date, end_date, wa_status, invite_link, archived, created_at, created_by, created_by_name)
       VALUES (?1, ?2, ?3, ?4, '2025-01-01', '2025-01-31', ?5, ?6, ?7, ?8, 1, 'Owner')`,
    )
    .bind(id, `T-grp-${id}`, `Test group ${id}`, gender, waStatus, link, archived, SEED_AT)
    .run();
}

async function addMember(
  groupId: number,
  studentId: number,
  o: {
    added_at?: string;
    invite_sent_at?: string | null;
    wa_added_at?: string | null;
    add_queued_at?: string | null;
    add_error?: string | null;
  } = {},
): Promise<void> {
  await B()
    .prepare(
      `INSERT INTO group_members (group_id, student_id, source, added_at, added_by, added_by_name,
                                  invite_sent_at, wa_added_at, add_queued_at, add_error)
       VALUES (?1, ?2, 'manual', ?3, 1, 'Owner', ?4, ?5, ?6, ?7)`,
    )
    .bind(
      groupId,
      studentId,
      o.added_at ?? SEED_AT,
      o.invite_sent_at ?? null,
      o.wa_added_at ?? null,
      o.add_queued_at ?? null,
      o.add_error ?? null,
    )
    .run();
}

/** Archives every student of the seed except those listed, so a test sees only the students it names. */
async function retireStudentsExcept(keep: number[]): Promise<void> {
  await B()
    .prepare(
      `UPDATE students
          SET status = 'archived', archived_at = ?1, archived_reason = 'test setup'
        WHERE id NOT IN (SELECT value FROM json_each(?2)) AND status = 'active'`,
    )
    .bind(SEED_AT, JSON.stringify(keep))
    .run();
}

function insertStudent(
  id: number,
  o: { gender: 'male' | 'female' | null; enrol: string; blocked?: 0 | 1 },
): D1PreparedStatement {
  return B()
    .prepare(
      `INSERT INTO students (id, uid, code, category, name, whatsapp, gender, dob, licence_class, licence_app_no,
                             stage, enrol_date, total_fee_paise, wa_blocked, created_at, created_by, created_by_name)
       VALUES (?1, ?2, ?3, 'licence_only', ?4, ?5, ?6, '2000-01-01', 'LMV', ?7, 'enrolled', ?8, 0, ?9, ?10, 1, 'Owner')`,
    )
    .bind(
      id,
      `T-stu-${id}`,
      `PLK-T${id}`,
      `Test Student ${id}`,
      `98470${String(id).padStart(5, '0')}`,
      o.gender,
      `APP-${id}`,
      o.enrol,
      o.blocked ?? 0,
      SEED_AT,
    );
}

async function alertsOf(session: Session) {
  const res = await call<{ items: Array<{ code: string; level: string; count: number | null; message: string; link: string | null }> }>(
    session,
    'GET',
    '/api/alerts',
  );
  expect(res.status).toBe(200);
  return res.json.items;
}

interface MemberJson {
  student: { id: number };
  state: string;
  wrong_gender: boolean;
}

async function membersOf(session: Session, groupId: number): Promise<MemberJson[]> {
  const res = await call<{ members: MemberJson[] }>(session, 'GET', `/api/groups/${groupId}`);
  expect(res.status).toBe(200);
  return res.json.members;
}

describe('D-129 stage B16 part 1 (T-GRP-39 to 51, 53; T-GRP-20, 25; T-DSH-12)', () => {
  beforeEach(async () => {
    setTestClock(DEFAULT_TEST_CLOCK);
    await seedTestDatabases(env);
    // The seed has three group members; a leftover from an earlier test would mean the storage was not rolled back.
    expect(await count(B(), 'SELECT COUNT(*) AS c FROM group_members')).toBe(3);
    expect(await count(B(), 'SELECT COUNT(*) AS c FROM students')).toBe(16);
  });

  afterEach(() => {
    resetTestClock();
  });

  it('T-GRP-39: EP-GRP-05 refuses a student with no gender with GENDER_REQUIRED, before the soft rule, and writes nothing', async () => {
    await setSender(0);
    const { boys } = await resetGroups();
    const staff = await signInAs('staff.a@test');
    const instructor = await signInAs('instructor.a@test');
    const before = await snapshot();

    const one = await call<ApiError>(staff, 'POST', `/api/groups/${boys}/members`, { student_ids: [8] });
    expect(one.status).toBe(422);
    expect(one.json.error.code).toBe('GENDER_REQUIRED');
    expect(one.json.error.message).toBe('Set the gender of Sam Thomas before adding them to a group.');
    expect(await snapshot()).toEqual(before);

    // A01 is male and fits the Boys group: the whole request is refused, so A01 is not added either.
    const two = await call<ApiError>(staff, 'POST', `/api/groups/${boys}/members`, { student_ids: [8, 1] });
    expect(two.status).toBe(422);
    expect(two.json.error.code).toBe('GENDER_REQUIRED');
    expect(await snapshot()).toEqual(before);

    // A06 is female: the soft rule GENDER_MISMATCH would answer 409, but the hard rule is checked first.
    const three = await call<ApiError>(staff, 'POST', `/api/groups/${boys}/members`, { student_ids: [8, 6] });
    expect(three.status).toBe(422);
    expect(three.json.error.code).toBe('GENDER_REQUIRED');
    expect(await snapshot()).toEqual(before);

    const setGender = await call(staff, 'PATCH', '/api/students/8', { gender: 'male' });
    expect(setGender.status).toBe(200);
    const after = await call<{ added: number; moved: number }>(staff, 'POST', `/api/groups/${boys}/members`, {
      student_ids: [8],
    });
    expect(after.status).toBe(200);
    expect(after.json).toEqual({ added: 1, moved: 0 });

    const asInstructor = await call<ApiError>(instructor, 'POST', `/api/groups/${boys}/members`, { student_ids: [1] });
    expect(asInstructor.status).toBe(403);
    expect(asInstructor.json.error.code).toBe('FORBIDDEN');
  });

  it('T-GRP-40: a confirmed GENDER_MISMATCH keeps the member with the "Wrong group" mark and counts it in the audit row', async () => {
    await setSender(0);
    const { boys } = await resetGroups();
    const staff = await signInAs('staff.a@test');

    // F = A06 (female), M = A01 (male), both in no group.
    const refused = await call<ApiError>(staff, 'POST', `/api/groups/${boys}/members`, { student_ids: [6] });
    expect(refused.status).toBe(409);
    expect(refused.json.error.code).toBe('CONFIRM_REQUIRED');
    expect(refused.json.error.confirm?.[0]?.code).toBe('GENDER_MISMATCH');
    expect(refused.json.error.confirm?.[0]?.data?.students.map((s) => s.name)).toEqual(['Divya Raj']);
    expect(await count(B(), 'SELECT COUNT(*) AS c FROM group_members')).toBe(0);
    expect(await count(B(), "SELECT COUNT(*) AS c FROM audit_log WHERE action LIKE 'group.member_%'")).toBe(0);

    const confirmed = await call<{ added: number }>(staff, 'POST', `/api/groups/${boys}/members`, {
      student_ids: [6],
      confirm: ['GENDER_MISMATCH'],
    });
    expect(confirmed.status).toBe(200);
    expect(confirmed.json).toEqual({ added: 1, moved: 0 });
    const boy = await call(staff, 'POST', `/api/groups/${boys}/members`, { student_ids: [1] });
    expect(boy.status).toBe(200);

    const members = await membersOf(staff, boys);
    expect(members.find((m) => m.student.id === 6)).toMatchObject({ wrong_gender: true, state: 'link_sent' });
    expect(members.find((m) => m.student.id === 1)).toMatchObject({ wrong_gender: false, state: 'link_sent' });

    const detail = await call<{ student: { group: { id: number; state: string; wrong_gender: boolean } | null } }>(
      staff,
      'GET',
      '/api/students/6',
    );
    expect(detail.json.student.group).toMatchObject({ id: boys, state: 'link_sent', wrong_gender: true });
    const list = await call<{ items: Array<{ id: number; group: { wrong_gender: boolean } | null }> }>(
      staff,
      'GET',
      '/api/students?limit=50',
    );
    expect(list.json.items.find((s) => s.id === 6)?.group?.wrong_gender).toBe(true);
    expect(list.json.items.find((s) => s.id === 1)?.group?.wrong_gender).toBe(false);

    const audits = await B()
      .prepare("SELECT summary, after_json FROM audit_log WHERE action = 'group.member_add' ORDER BY id")
      .all<{ summary: string; after_json: string }>();
    expect(audits.results).toHaveLength(2);
    expect(JSON.parse(audits.results[0]!.after_json).gender_mismatch).toBe(1);
    expect(audits.results[0]!.summary.endsWith('1 of the other gender')).toBe(true);
    expect(JSON.parse(audits.results[1]!.after_json).gender_mismatch).toBe(0);
    expect(audits.results[1]!.summary).not.toContain('of the other gender');
  });

  it('T-GRP-41: GROUP_WRONG_GENDER counts current students only, for staff and the Super Admin, and clears on a move', async () => {
    await setSender(0);
    const { boys, girls } = await resetGroups();
    const staff = await signInAs('staff.a@test');
    const owner = await signInAs('owner@test');
    const instructor = await signInAs('instructor.a@test');
    const vehicle = await signInAs('vehicle.a@test');

    // F = A06 is confirmed into the Boys group. The others must not be counted: an archived student (A10), a
    // past student (A15) and a student of an archived Boys group (A13).
    const add = await call(staff, 'POST', `/api/groups/${boys}/members`, { student_ids: [6], confirm: ['GENDER_MISMATCH'] });
    expect(add.status).toBe(200);
    await B().prepare("UPDATE students SET status = 'archived', archived_at = ?1, archived_reason = 'x' WHERE id = 10").bind(SEED_AT).run();
    await addMember(boys, 10);
    await addMember(boys, 15);
    await addGroup(3, 'male', 'manual', 1, 'https://chat.whatsapp.com/OLDBOYS');
    await addMember(3, 13);

    for (const session of [staff, owner]) {
      const alert = (await alertsOf(session)).find((a) => a.code === 'GROUP_WRONG_GENDER');
      expect(alert).toEqual({
        code: 'GROUP_WRONG_GENDER',
        level: 'warning',
        count: 1,
        message: '1 student is in a group of the other gender.',
        link: '/b/pulikkal/groups',
      });
    }
    for (const session of [instructor, vehicle]) {
      const res = await call<ApiError>(session, 'GET', '/api/alerts');
      expect(res.status).toBe(403);
      expect(res.json.error.code).toBe('FORBIDDEN');
    }

    const move = await call<{ added: number; moved: number }>(staff, 'POST', `/api/groups/${girls}/members`, { student_ids: [6] });
    expect(move.json).toEqual({ added: 0, moved: 1 });
    expect((await alertsOf(staff)).some((a) => a.code === 'GROUP_WRONG_GENDER')).toBe(false);
    const detail = await call<{ student: { group: { wrong_gender: boolean } } }>(staff, 'GET', '/api/students/6');
    expect(detail.json.student.group.wrong_gender).toBe(false);
  });

  it('T-GRP-42: EP-STU-04 saves a gender edit of a member of the other gender and answers group_mismatch, moving no group', async () => {
    await setSender(0);
    const { boys, girls } = await resetGroups();
    const staff = await signInAs('staff.a@test');

    // S = A01 (Boys, enrolled inside the December period), T = A07 (Boys, enrolled 2027-03-01: no Girls group
    // covers it), U = A12 (no group), V = A06 (Girls).
    await B().prepare("UPDATE students SET enrol_date = '2027-03-01' WHERE id = 7").run();
    await addMember(boys, 1);
    await addMember(boys, 7);
    await addMember(girls, 6);
    const membersBefore = await B().prepare('SELECT group_id, student_id FROM group_members ORDER BY id').all();

    type Patched = {
      student: { group: { wrong_gender: boolean } | null };
      group_mismatch: { current: { id: number; name: string }; suggested: { id: number; name: string } | null } | null;
    };
    const s = await call<Patched>(staff, 'PATCH', '/api/students/1', { gender: 'female' });
    expect(s.status).toBe(200);
    expect(s.json.group_mismatch).toEqual({
      current: { id: boys, name: 'Pulikkal Boys Dec 2026' },
      suggested: { id: girls, name: 'Pulikkal Girls Dec 2026' },
    });
    expect(s.json.student.group?.wrong_gender).toBe(true);

    const t = await call<Patched>(staff, 'PATCH', '/api/students/7', { gender: 'female' });
    expect(t.json.group_mismatch).toEqual({ current: { id: boys, name: 'Pulikkal Boys Dec 2026' }, suggested: null });
    const u = await call<Patched>(staff, 'PATCH', '/api/students/12', { gender: 'female' });
    expect(u.json.group_mismatch).toBeNull();
    const v = await call<Patched>(staff, 'PATCH', '/api/students/6', { name: 'Divya R' });
    expect(v.json.group_mismatch).toBeNull();

    expect((await B().prepare('SELECT group_id, student_id FROM group_members ORDER BY id').all()).results).toEqual(
      membersBefore.results,
    );
    const audit = await B()
      .prepare("SELECT before_json, after_json FROM audit_log WHERE action = 'student.update' AND student_id = 1")
      .first<{ before_json: string; after_json: string }>();
    expect(JSON.parse(audit!.before_json)).toEqual({ gender: 'male' });
    expect(JSON.parse(audit!.after_json)).toEqual({ gender: 'female' });

    expect((await alertsOf(staff)).find((a) => a.code === 'GROUP_WRONG_GENDER')?.count).toBe(2);

    // "Move to Girls Dec?": the screen answers with EP-GRP-05, and no confirm is needed now.
    const move = await call<{ added: number; moved: number }>(staff, 'POST', `/api/groups/${girls}/members`, { student_ids: [1] });
    expect(move.status).toBe(200);
    expect(move.json).toEqual({ added: 0, moved: 1 });
    expect((await alertsOf(staff)).find((a) => a.code === 'GROUP_WRONG_GENDER')?.count).toBe(1);
  });

  it('T-GRP-43: EP-GRP-12 places the waiting students of the group gender, oldest first, and never a student with no gender', async () => {
    await setSender(0);
    const { boys, girls } = await resetGroups();
    const staff = await signInAs('staff.a@test');
    const instructor = await signInAs('instructor.a@test');

    // M1 = A01 (2026-09-01), M2 = A07 (2026-11-20), M3 = A09 (archived), M4 = A14 (past), M5 = A12 (already in the
    // Boys group), F1 = A06, and A08 (no gender). Every other student is archived, so none is waiting.
    await retireStudentsExcept([1, 6, 7, 8, 9, 12, 14]);
    await B().prepare("UPDATE students SET enrol_date = '2026-09-01' WHERE id = 1").run();
    await B().prepare("UPDATE students SET enrol_date = '2026-11-20' WHERE id = 7").run();
    await addMember(boys, 12);
    const before = await snapshot();

    const dry = await call<{ count: number; students: Ref[] }>(staff, 'POST', `/api/groups/${boys}/place-waiting`, { dry_run: true });
    expect(dry.status).toBe(200);
    expect(dry.json.count).toBe(2);
    expect(dry.json.students.map((s) => s.id)).toEqual([1, 7]);
    expect(await snapshot()).toEqual(before);

    const key = 'place-waiting-1';
    const run = await call<{ placed: number; steps: Record<string, number>; remaining: number }>(
      staff,
      'POST',
      `/api/groups/${boys}/place-waiting`,
      { dry_run: false },
      { idem: key },
    );
    expect(run.status).toBe(200);
    expect(run.json).toEqual({
      placed: 2,
      steps: { adding: 0, link_sent: 2, waiting_for_group: 0, limit_reached: 0, needs_staff: 0, in_group: 0 },
      remaining: 0,
    });
    const members = await B()
      .prepare('SELECT student_id, source, invite_sent_at FROM group_members WHERE group_id = ?1 AND student_id IN (1, 7) ORDER BY student_id')
      .bind(boys)
      .all<{ student_id: number; source: string; invite_sent_at: string | null }>();
    expect(members.results.map((m) => [m.student_id, m.source, m.invite_sent_at !== null])).toEqual([
      [1, 'manual', true],
      [7, 'manual', true],
    ]);
    const invites = await B()
      .prepare("SELECT dedupe_key FROM wa_outbox WHERE template_kind = 'group_invite' ORDER BY dedupe_key")
      .all<{ dedupe_key: string }>();
    expect(invites.results.map((r) => r.dedupe_key)).toEqual([`invite:${boys}:1:${TODAY}`, `invite:${boys}:7:${TODAY}`]);
    const audits = await B()
      .prepare("SELECT after_json FROM audit_log WHERE action = 'group.place_waiting'")
      .all<{ after_json: string }>();
    expect(audits.results).toHaveLength(1);
    expect(JSON.parse(audits.results[0]!.after_json)).toMatchObject({ placed: 2, remaining: 0, steps: { link_sent: 2 } });

    // The same key answers the same body and writes nothing more.
    const replay = await call(staff, 'POST', `/api/groups/${boys}/place-waiting`, { dry_run: false }, { idem: key });
    expect(replay.headers.get('Idempotent-Replay')).toBe('true');
    expect(replay.json).toEqual(run.json);

    const again = await call<{ placed: number; remaining: number }>(staff, 'POST', `/api/groups/${boys}/place-waiting`, { dry_run: false });
    expect(again.json).toMatchObject({ placed: 0, remaining: 0 });

    const girlsRun = await call<{ placed: number }>(staff, 'POST', `/api/groups/${girls}/place-waiting`, { dry_run: false });
    expect(girlsRun.json.placed).toBe(1);
    expect(
      (await B().prepare('SELECT student_id FROM group_members WHERE group_id = ?1').bind(girls).all<{ student_id: number }>()).results.map(
        (r) => r.student_id,
      ),
    ).toEqual([6]);
    // M3, M4 and A08 are never taken, whatever the group.
    expect(await count(B(), 'SELECT COUNT(*) AS c FROM group_members WHERE student_id IN (8, 9, 14)')).toBe(0);

    await addGroup(5, 'male', 'manual', 1, 'https://chat.whatsapp.com/ARCH');
    const afterRuns = await snapshot();
    const archived = await call<ApiError>(staff, 'POST', '/api/groups/5/place-waiting', { dry_run: false });
    expect(archived.status).toBe(409);
    expect(archived.json.error.code).toBe('WRONG_STATUS');
    expect(await snapshot()).toEqual(afterRuns);

    const forbidden = await call<ApiError>(instructor, 'POST', `/api/groups/${boys}/place-waiting`, { dry_run: true });
    expect(forbidden.status).toBe(403);
  });

  it('T-GRP-44: EP-GRP-12 takes at most 200 students in a call and says how many still wait', async () => {
    await setSender(0);
    const { boys } = await resetGroups();
    const staff = await signInAs('staff.a@test');
    await retireStudentsExcept([]);
    await B().batch(Array.from({ length: 205 }, (_, i) => insertStudent(100 + i, { gender: 'male', enrol: '2026-12-05' })));

    const dry = await call<{ count: number; students: Ref[] }>(staff, 'POST', `/api/groups/${boys}/place-waiting`, { dry_run: true });
    expect(dry.json.count).toBe(205);
    expect(dry.json.students).toHaveLength(200);
    expect(dry.json.students[0]!.id).toBe(100);
    expect(dry.json.students[199]!.id).toBe(299);

    const first = await call<{ placed: number; steps: Record<string, number>; remaining: number }>(
      staff,
      'POST',
      `/api/groups/${boys}/place-waiting`,
      { dry_run: false },
    );
    expect(first.json.placed).toBe(200);
    expect(first.json.remaining).toBe(5);
    expect(first.json.steps.link_sent).toBe(200);
    expect(await count(B(), "SELECT COUNT(*) AS c FROM audit_log WHERE action = 'group.place_waiting'")).toBe(1);

    const second = await call<{ placed: number; remaining: number }>(staff, 'POST', `/api/groups/${boys}/place-waiting`, { dry_run: false });
    expect(second.json).toMatchObject({ placed: 5, remaining: 0 });
    expect(await count(B(), "SELECT COUNT(*) AS c FROM audit_log WHERE action = 'group.place_waiting'")).toBe(2);
    expect(await count(B(), `SELECT COUNT(*) AS c FROM group_members WHERE group_id = ${boys}`)).toBe(205);
  });

  it('T-GRP-45: EP-GRP-13 sends the link again on a new business date, skips what needs staff, and lists D and E nowhere', async () => {
    await setSender(0);
    const { boys } = await resetGroups();
    const staff = await signInAs('staff.a@test');

    // A = A01 (to add), B = A02 (link sent yesterday), C = A05 (link sent today), D = A07 (in the group),
    // E = A12 (adding), G = A16 (Do not message), H = A11 (not on WhatsApp), I = A09 (archived). Oldest first.
    await B().prepare('UPDATE students SET wa_blocked = 1 WHERE id = 16').run();
    const order: Array<[number, Parameters<typeof addMember>[2]]> = [
      [1, {}],
      [2, { invite_sent_at: YESTERDAY_AT }],
      [5, { invite_sent_at: SEED_AT }],
      [7, { wa_added_at: SEED_AT, invite_sent_at: SEED_AT }],
      [12, { add_queued_at: SEED_AT }],
      [16, {}],
      [11, {}],
      [9, {}],
    ];
    for (const [i, [studentId, o]] of order.entries()) {
      await addMember(boys, studentId, { ...o, added_at: `2026-12-10T00:00:0${i}Z` });
    }
    const before = await snapshot();

    type Skip = { student: Ref; reason: string };
    const dry = await call<{ adds: Ref[]; links: Ref[]; skipped: Skip[]; remaining: number; estimate: { count: number } }>(
      staff,
      'POST',
      `/api/groups/${boys}/bring-in`,
      { dry_run: true },
    );
    expect(dry.status).toBe(200);
    expect(dry.json.adds).toEqual([]);
    expect(dry.json.links.map((s) => s.id)).toEqual([1, 2]);
    expect(dry.json.skipped.map((s) => [s.student.id, s.reason])).toEqual([
      [5, 'already_today'],
      [16, 'needs_staff'],
      [11, 'needs_staff'],
      [9, 'needs_staff'],
    ]);
    expect(dry.json.remaining).toBe(0);
    expect(dry.json.estimate.count).toBe(2);
    expect(await snapshot()).toEqual(before);

    const key = 'bring-in-1';
    const run = await call<{ adds_queued: number; links_queued: number; skipped: Skip[]; remaining: number }>(
      staff,
      'POST',
      `/api/groups/${boys}/bring-in`,
      { dry_run: false },
      { idem: key },
    );
    expect(run.status).toBe(200);
    expect(run.json).toMatchObject({ adds_queued: 0, links_queued: 2, remaining: 0 });
    expect(run.json.skipped).toHaveLength(4);
    const invites = await B()
      .prepare("SELECT dedupe_key FROM wa_outbox WHERE template_kind = 'group_invite' ORDER BY dedupe_key")
      .all<{ dedupe_key: string }>();
    expect(invites.results.map((r) => r.dedupe_key)).toEqual([`invite:${boys}:1:${TODAY}`, `invite:${boys}:2:${TODAY}`]);
    const sentAt = await B()
      .prepare('SELECT student_id, invite_sent_at FROM group_members WHERE student_id IN (1, 2) ORDER BY student_id')
      .all<{ student_id: number; invite_sent_at: string }>();
    expect(sentAt.results.map((r) => r.invite_sent_at.slice(0, 10))).toEqual([TODAY, TODAY]);
    const audits = await B()
      .prepare("SELECT after_json FROM audit_log WHERE action = 'group.bring_in'")
      .all<{ after_json: string }>();
    expect(audits.results).toHaveLength(1);
    expect(JSON.parse(audits.results[0]!.after_json)).toMatchObject({ adds: 0, links: 2, skipped: 4, remaining: 0 });

    const replay = await call(staff, 'POST', `/api/groups/${boys}/bring-in`, { dry_run: false }, { idem: key });
    expect(replay.headers.get('Idempotent-Replay')).toBe('true');
    expect(replay.json).toEqual(run.json);

    const second = await call<{ links_queued: number; skipped: Skip[] }>(staff, 'POST', `/api/groups/${boys}/bring-in`, { dry_run: false });
    expect(second.json.links_queued).toBe(0);
    expect(second.json.skipped.filter((s) => s.reason === 'already_today').map((s) => s.student.id)).toEqual([1, 2, 5]);

    // One day later every member who has not joined is sent the link again, C included.
    setTestClock('2026-12-21T04:30:00Z');
    const next = await call<{ links_queued: number; skipped: Skip[] }>(staff, 'POST', `/api/groups/${boys}/bring-in`, { dry_run: false });
    expect(next.json.links_queued).toBe(3);
    expect(next.json.skipped.map((s) => s.reason)).toEqual(['needs_staff', 'needs_staff', 'needs_staff']);
    expect(await count(B(), "SELECT COUNT(*) AS c FROM wa_outbox WHERE dedupe_key LIKE 'invite:%:2026-12-21'")).toBe(3);
  });

  it('T-GRP-46: EP-GRP-13 falls back to the link when the day\'s adds are used up or the last add was refused', async () => {
    await setSender(2);
    const { boys } = await resetGroups();
    const staff = await signInAs('staff.a@test');
    await env.DB_CENTRAL.prepare(
      "INSERT INTO wa_send_counts (sender_id, day, hour, count, adds) VALUES (1, ?1, 10, 0, 1)",
    )
      .bind(TODAY)
      .run();
    const failuresBefore = await env.DB_CENTRAL.prepare('SELECT consecutive_failures AS f FROM wa_senders WHERE id = 1').first<{ f: number }>();

    // J1..J5 = A01, A02, A05, A07, A12, oldest first; J2 was refused and sent the link yesterday.
    const ids = [1, 2, 5, 7, 12];
    for (const [i, studentId] of ids.entries()) {
      await addMember(boys, studentId, {
        added_at: `2026-12-10T00:00:0${i}Z`,
        ...(studentId === 2 ? { add_error: 'refused', invite_sent_at: YESTERDAY_AT } : {}),
      });
    }

    const run = await call<{ adds_queued: number; links_queued: number; skipped: unknown[]; remaining: number }>(
      staff,
      'POST',
      `/api/groups/${boys}/bring-in`,
      { dry_run: false },
    );
    expect(run.status).toBe(200);
    expect(run.json).toEqual({ adds_queued: 1, links_queued: 4, skipped: [], remaining: 0 });

    const jobs = await B()
      .prepare("SELECT dedupe_key, student_id FROM wa_outbox WHERE job = 'add_member'")
      .all<{ dedupe_key: string; student_id: number }>();
    expect(jobs.results).toEqual([{ dedupe_key: `grpadd:${boys}:1:${TODAY}`, student_id: 1 }]);
    const queued = await B().prepare('SELECT add_queued_at FROM group_members WHERE student_id = 1').first<{ add_queued_at: string | null }>();
    expect(queued?.add_queued_at).not.toBeNull();
    const invites = await B()
      .prepare("SELECT student_id FROM wa_outbox WHERE template_kind = 'group_invite' ORDER BY student_id")
      .all<{ student_id: number }>();
    expect(invites.results.map((r) => r.student_id)).toEqual([2, 5, 7, 12]);
    const adds = await env.DB_CENTRAL.prepare('SELECT COALESCE(SUM(adds), 0) AS n FROM wa_send_counts WHERE sender_id = 1').first<{ n: number }>();
    expect(adds?.n).toBe(2);
    const failuresAfter = await env.DB_CENTRAL.prepare('SELECT consecutive_failures AS f FROM wa_senders WHERE id = 1').first<{ f: number }>();
    expect(failuresAfter?.f).toBe(failuresBefore?.f);
  });

  it('T-GRP-47: EP-GRP-13 refuses a group that is not ready, a branch with no sender and an archived group, and bad bodies', async () => {
    await setSender(0);
    const { boys } = await resetGroups();
    const staff = await signInAs('staff.a@test');
    const staffB = await signInAs('staff.b@test');
    const instructor = await signInAs('instructor.a@test');
    await addGroup(3, 'male', 'pending', 0, null);
    await addGroup(4, 'male', 'manual', 1, 'https://chat.whatsapp.com/ARCH');
    // branch2 has no sender; its seed has a ready Boys group (id 1) with a link.
    const before = await snapshot();
    const before2 = await snapshot(env.DB_BRANCH_BRANCH2);

    for (const dry_run of [true, false]) {
      const notReady = await call<ApiError>(staff, 'POST', '/api/groups/3/bring-in', { dry_run });
      expect([notReady.status, notReady.json.error.code]).toEqual([422, 'GROUP_NOT_READY']);
      const noSender = await call<ApiError>(staffB, 'POST', '/api/groups/1/bring-in', { dry_run }, { branch: 'branch2' });
      expect([noSender.status, noSender.json.error.code]).toEqual([422, 'WA_NO_SENDER']);
      const archived = await call<ApiError>(staff, 'POST', '/api/groups/4/bring-in', { dry_run });
      expect([archived.status, archived.json.error.code]).toEqual([409, 'WRONG_STATUS']);
    }
    expect(await snapshot()).toEqual(before);
    expect(await snapshot(env.DB_BRANCH_BRANCH2)).toEqual(before2);

    const asInstructor = await call<ApiError>(instructor, 'POST', `/api/groups/${boys}/bring-in`, { dry_run: true });
    expect(asInstructor.status).toBe(403);
    const noFlag = await call<ApiError>(staff, 'POST', `/api/groups/${boys}/bring-in`, {});
    expect([noFlag.status, noFlag.json.error.code]).toEqual([400, 'VALIDATION']);
    const unknown = await call<ApiError>(staff, 'POST', `/api/groups/${boys}/bring-in`, { dry_run: true, extra: 1 });
    expect([unknown.status, unknown.json.error.code]).toEqual([400, 'VALIDATION']);
  });

  it('T-GRP-48: EP-GRP-13 queues at most 200 members; skipped members do not count towards the 200', async () => {
    await setSender(0);
    const { boys } = await resetGroups();
    const staff = await signInAs('staff.a@test');
    await retireStudentsExcept([]);
    await B().batch(
      Array.from({ length: 250 }, (_, i) =>
        insertStudent(100 + i, { gender: 'male', enrol: '2026-12-05', blocked: i < 30 ? 1 : 0 }),
      ),
    );
    await B().batch(
      Array.from({ length: 250 }, (_, i) =>
        B()
          .prepare(
            `INSERT INTO group_members (group_id, student_id, source, added_at, added_by, added_by_name)
             VALUES (?1, ?2, 'manual', ?3, 1, 'Owner')`,
          )
          .bind(boys, 100 + i, new Date(Date.UTC(2026, 11, 1, 0, 0, i)).toISOString()),
      ),
    );

    type Run = { links_queued: number; skipped: Array<{ reason: string }>; remaining: number };
    const first = await call<Run>(staff, 'POST', `/api/groups/${boys}/bring-in`, { dry_run: false });
    expect(first.json.links_queued).toBe(200);
    expect(first.json.skipped).toHaveLength(30);
    expect(first.json.skipped.every((s) => s.reason === 'needs_staff')).toBe(true);
    expect(first.json.remaining).toBe(20);

    const second = await call<Run>(staff, 'POST', `/api/groups/${boys}/bring-in`, { dry_run: false });
    expect(second.json.links_queued).toBe(20);
    expect(second.json.skipped.filter((s) => s.reason === 'already_today')).toHaveLength(200);
    expect(second.json.skipped.filter((s) => s.reason === 'needs_staff')).toHaveLength(30);
    expect(second.json.remaining).toBe(0);
  });

  it('T-GRP-49: the chip of a member is the same in EP-STU-01, EP-STU-03 and EP-GRP-03, and an instructor never gets it', async () => {
    await setSender(0);
    const { boys } = await resetGroups();
    const staff = await signInAs('staff.a@test');
    const instructor = await signInAs('instructor.a@test');
    await addGroup(3, 'male', 'creating', 0, null);

    // A01 in the group, A02 adding, A05 link sent only, A07 none of the three, A12 none of the three in a group
    // made before D-113 that is still `creating`; A06 and A08 are in no group, and A08 has no gender.
    await addMember(boys, 1, { wa_added_at: SEED_AT, invite_sent_at: SEED_AT });
    await addMember(boys, 2, { add_queued_at: SEED_AT });
    await addMember(boys, 5, { invite_sent_at: SEED_AT });
    await addMember(boys, 7);
    await addMember(3, 12);

    const expected: Record<number, string> = { 1: 'in_group', 2: 'adding', 5: 'link_sent', 7: 'to_add', 12: 'to_add' };
    const list = await call<{ items: Array<{ id: number; group: { state: string } | null }> }>(staff, 'GET', '/api/students?limit=50');
    for (const [id, state] of Object.entries(expected)) {
      const row = list.json.items.find((s) => s.id === Number(id));
      expect(row?.group?.state, `student ${id} in the list`).toBe(state);
      const detail = await call<{ student: { group: { state: string } | null } }>(staff, 'GET', `/api/students/${id}`);
      expect(detail.json.student.group?.state, `student ${id} in the profile`).toBe(state);
    }
    expect(list.json.items.find((s) => s.id === 6)?.group).toBeNull();
    expect(list.json.items.find((s) => s.id === 8)?.group).toBeNull();
    expect((await call<{ student: { group: unknown } }>(staff, 'GET', '/api/students/8')).json.student.group).toBeNull();

    for (const m of await membersOf(staff, boys)) {
      expect(m.state, `member ${m.student.id}`).toBe(expected[m.student.id]);
    }
    expect((await membersOf(staff, 3))[0]).toMatchObject({ state: 'to_add', wrong_gender: false });

    const own = await call<{ items: Array<Record<string, unknown>> }>(instructor, 'GET', '/api/students?limit=50');
    expect(own.status).toBe(200);
    expect(own.json.items.length).toBeGreaterThan(0);
    for (const item of own.json.items) expect(item).not.toHaveProperty('group');
    const ownDetail = await call<{ student: Record<string, unknown> }>(instructor, 'GET', '/api/students/1');
    expect(ownDetail.json.student).not.toHaveProperty('group');
    // D-136: an instructor reaches every current student (A05 too) but never a past one (A14).
    const reached = await call<{ student: Record<string, unknown> }>(instructor, 'GET', '/api/students/5');
    expect(reached.status).toBe(200);
    expect(reached.json.student).not.toHaveProperty('group');
    const other = await call<ApiError>(instructor, 'GET', '/api/students/14');
    expect([other.status, other.json.error.code]).toEqual([403, 'FORBIDDEN']);
  });

  it('T-GRP-50: GROUP_TO_ADD counts members who have not joined, links sent included, and links to the one group', async () => {
    await setSender(0);
    const { boys, girls } = await resetGroups();
    const staff = await signInAs('staff.a@test');

    // G1 = Boys: X = A01 (to add), Y = A02 (link sent), Z = A07 (in the group). G2 = Girls has no member.
    await addMember(boys, 1);
    await addMember(boys, 2, { invite_sent_at: SEED_AT });
    await addMember(boys, 7, { wa_added_at: SEED_AT, invite_sent_at: SEED_AT });
    const alert = async () => (await alertsOf(staff)).find((a) => a.code === 'GROUP_TO_ADD');

    expect(await alert()).toEqual({
      code: 'GROUP_TO_ADD',
      level: 'info',
      count: 2,
      message: '2 students have not joined their WhatsApp group.',
      link: `/b/pulikkal/groups/${boys}`,
    });
    expect(await countGroupToAdd(B())).toBe(2);

    const mark = await call(staff, 'POST', `/api/groups/${boys}/members/mark-added`, { student_ids: [2], added: true });
    expect(mark.status).toBe(200);
    expect(await alert()).toMatchObject({ count: 1, message: '1 student has not joined their WhatsApp group.' });
    expect(await countGroupToAdd(B())).toBe(1);

    // W = A06 joins the Girls group with direct adding off, so she is sent the link and has not joined.
    const add = await call(staff, 'POST', `/api/groups/${girls}/members`, { student_ids: [6] });
    expect(add.status).toBe(200);
    expect(await alert()).toMatchObject({ count: 2, link: '/b/pulikkal/groups' });
    expect(await countGroupToAdd(B())).toBe(2);

    // A direct add is queued for X: X is `adding` and no longer counted; the link opens the Girls group.
    await setSender(20);
    const queued = await call<{ queued: number }>(staff, 'POST', `/api/groups/${boys}/wa-add`, { student_ids: [1] });
    expect(queued.json.queued).toBe(1);
    expect(await alert()).toMatchObject({ count: 1, link: `/b/pulikkal/groups/${girls}` });
    expect(await countGroupToAdd(B())).toBe(1);
  });

  it('T-GRP-51: STUDENT_NO_GROUP adds a second sentence for the students with no gender, and drops it when the gender is set', async () => {
    await setSender(0);
    await retireStudentsExcept([1, 6, 8, 2, 3, 4]);
    const staff = await signInAs('staff.a@test');
    const alert = async () => (await alertsOf(staff)).find((a) => a.code === 'STUDENT_NO_GROUP');

    // A01, A06 and A08 are in no group (A02, A03 and A04 are members); A08 has no gender.
    await B().prepare('DELETE FROM group_members WHERE student_id IN (1, 6, 8)').run();
    expect(await alert()).toEqual({
      code: 'STUDENT_NO_GROUP',
      level: 'info',
      count: 3,
      message: '3 current students are not in a WhatsApp group. 1 needs their gender set first.',
      link: '/b/pulikkal/students?group_id=none',
    });

    const set = await call(staff, 'PATCH', '/api/students/8', { gender: 'male' });
    expect(set.status).toBe(200);
    expect(await alert()).toMatchObject({ count: 3, message: '3 current students are not in a WhatsApp group.' });
  });

  it('T-GRP-53: EP-SET-01 and EP-SET-02 read and save groups.auto_check, for the Super Admin only', async () => {
    const staff = await signInAs('staff.a@test');
    const owner = await signInAs('owner@test');
    await B().prepare(`UPDATE settings SET value_json = '{"name_pattern":"{branch} {gender}"}' WHERE key = 'groups'`).run();
    const groupsOf = async () =>
      (await call<{ groups: { name_pattern: string; auto_check?: boolean } }>(staff, 'GET', '/api/settings')).json.groups;

    expect(await groupsOf()).toEqual({ name_pattern: '{branch} {gender}', auto_check: false });

    const asStaff = await call<ApiError>(staff, 'PUT', '/api/settings/groups', { name_pattern: '{branch} {gender}', auto_check: true });
    expect([asStaff.status, asStaff.json.error.code]).toEqual([403, 'FORBIDDEN']);

    const on = await call(owner, 'PUT', '/api/settings/groups', { name_pattern: '{branch} {gender}', auto_check: true });
    expect(on.status).toBe(200);
    expect(on.json).toEqual({ name_pattern: '{branch} {gender}', auto_check: true });
    const audit = await B()
      .prepare("SELECT before_json, after_json FROM audit_log WHERE action = 'settings.update' ORDER BY id DESC LIMIT 1")
      .first<{ before_json: string; after_json: string }>();
    expect(JSON.parse(audit!.before_json)).toEqual({ groups: { name_pattern: '{branch} {gender}', auto_check: false } });
    expect(JSON.parse(audit!.after_json)).toEqual({ groups: { name_pattern: '{branch} {gender}', auto_check: true } });
    expect((await groupsOf()).auto_check).toBe(true);

    const bad = await call<ApiError>(owner, 'PUT', '/api/settings/groups', { name_pattern: '{branch} {gender}', auto_check: 'yes' });
    expect([bad.status, bad.json.error.code]).toEqual([400, 'VALIDATION']);
    expect((await groupsOf()).auto_check).toBe(true);

    const without = await call(owner, 'PUT', '/api/settings/groups', { name_pattern: '{branch} {gender}' });
    expect(without.status).toBe(200);
    expect(without.json).toEqual({ name_pattern: '{branch} {gender}', auto_check: false });
    expect((await groupsOf()).auto_check).toBe(false);
  });

  it('T-GRP-20 (D-129): a member who was sent the link has not joined, so the alert counts all four members', async () => {
    await setSender(0);
    const { boys } = await resetGroups('ready');
    const staff = await signInAs('staff.a@test');

    // Not on WhatsApp (A11), Do not message (A12) and a normal student (A01) are added with EP-GRP-05. An archived
    // student (A09) cannot be added by it (STUDENT_ARCHIVED), so that member is built directly, as a student
    // archived after being added would be.
    await B().prepare('UPDATE students SET wa_blocked = 1 WHERE id = 12').run();
    await addMember(boys, 9);
    const add = await call<{ added: number }>(staff, 'POST', `/api/groups/${boys}/members`, { student_ids: [11, 12, 1] });
    expect(add.json).toEqual({ added: 3, moved: 0 });

    const invites = await B().prepare("SELECT student_id FROM wa_outbox WHERE template_kind = 'group_invite'").all<{ student_id: number }>();
    expect(invites.results.map((r) => r.student_id)).toEqual([1]);
    const group = await call<{ group: { waiting_count: number } }>(staff, 'GET', `/api/groups/${boys}`);
    expect(group.json.group.waiting_count).toBe(3);
    expect((await alertsOf(staff)).find((a) => a.code === 'GROUP_TO_ADD')?.count).toBe(4);
  });

  it('T-GRP-25 (D-129): members left at limit_reached are counted by the alert, and the one who is being added is not', async () => {
    await setSender(2);
    const { boys } = await resetGroups('ready');
    const staff = await signInAs('staff.a@test');
    await env.DB_CENTRAL.prepare(
      "INSERT INTO wa_send_counts (sender_id, day, hour, count, adds) VALUES (1, ?1, 10, 0, 1)",
    )
      .bind(TODAY)
      .run();

    const steps: string[] = [];
    for (const n of [1, 2, 3]) {
      const res = await call<{ placement: { step: string } | null }>(staff, 'POST', '/api/students', {
        category: 'learning_licence',
        name: `Limit Boy ${n}`,
        whatsapp: `984705020${n}`,
        gender: 'male',
        dob: '2003-04-10',
        licence_class: 'LMV',
        enrol_date: '2026-12-14',
      });
      expect(res.status).toBe(200);
      steps.push(res.json.placement!.step);
    }
    expect(steps).toEqual(['adding', 'limit_reached', 'limit_reached']);

    const adds = await env.DB_CENTRAL.prepare('SELECT COALESCE(SUM(adds), 0) AS n FROM wa_send_counts WHERE sender_id = 1').first<{ n: number }>();
    expect(adds?.n).toBe(2);
    expect(await count(B(), "SELECT COUNT(*) AS c FROM wa_outbox WHERE job = 'add_member'")).toBe(1);
    expect(await count(B(), "SELECT COUNT(*) AS c FROM wa_outbox WHERE template_kind = 'group_invite'")).toBe(0);
    const group = await call<{ group: { waiting_count: number } }>(staff, 'GET', `/api/groups/${boys}`);
    expect(group.json.group.waiting_count).toBe(2);
    expect((await alertsOf(staff)).find((a) => a.code === 'GROUP_TO_ADD')?.count).toBe(2);
  });

  it('T-DSH-12 (D-129): the seed\'s A04, sent the link and not joined, is counted together with A10, who needs a person', async () => {
    const staff = await signInAs('staff.a@test');
    const girls = (await B().prepare("SELECT id FROM groups WHERE name LIKE '%Girls%'").first<{ id: number }>())!.id;
    const alert = async () => (await alertsOf(staff)).find((a) => a.code === 'GROUP_TO_ADD');

    // A10 is marked Do not message: she is added to the Girls group and no link is queued.
    const add = await call(staff, 'POST', `/api/groups/${girls}/members`, { student_ids: [10] });
    expect(add.status).toBe(200);
    expect(await alert()).toEqual({
      code: 'GROUP_TO_ADD',
      level: 'info',
      count: 2,
      message: '2 students have not joined their WhatsApp group.',
      link: `/b/pulikkal/groups/${girls}`,
    });

    await call(staff, 'POST', `/api/groups/${girls}/members/mark-added`, { student_ids: [10], added: true });
    expect(await alert()).toMatchObject({ count: 1, message: '1 student has not joined their WhatsApp group.' });
    await call(staff, 'POST', `/api/groups/${girls}/members/mark-added`, { student_ids: [4], added: true });
    expect(await alert()).toBeUndefined();
  });

  it('T-GRP-56 (BR-GRP-16): Bring in queues a new add for a member whose add of today ended, and a link when it cannot', async () => {
    await setSender(20);
    const { boys } = await resetGroups();
    const staff = await signInAs('staff.a@test');
    await addMember(boys, 1, { added_at: '2026-12-10T00:00:00Z' });
    await addMember(boys, 2, { added_at: '2026-12-10T00:00:01Z' });
    const outbox = (studentId: number, status: string) =>
      B()
        .prepare(
          `INSERT INTO wa_outbox (uid, job, template_kind, target_type, target, student_id, body, priority, send_after,
                                  expires_at, status, attempts, dedupe_key, related_type, related_id, created_at)
           VALUES (?1, 'add_member', 'add_member', 'phone', '919847000000', ?2, 'link', 2, ?3, ?3, ?4, 1, ?5, 'group', ?6, ?3)`,
        )
        .bind(`T-add-${studentId}`, studentId, SEED_AT, status, `grpadd:${boys}:${studentId}:${TODAY}`, boys);
    // A01: the add of today was cancelled. A02: it was sent, and a later check found A02 missing again.
    await B().batch([outbox(1, 'cancelled'), outbox(2, 'sent')]);
    const oldRow = await B().prepare('SELECT id FROM wa_outbox WHERE student_id = 1').first<{ id: number }>();

    const run = await call<{ adds_queued: number; links_queued: number }>(staff, 'POST', `/api/groups/${boys}/bring-in`, { dry_run: false });
    expect(run.status).toBe(200);
    expect(run.json).toMatchObject({ adds_queued: 1, links_queued: 1 });

    const rows = await B()
      .prepare("SELECT status, dedupe_key FROM wa_outbox WHERE job = 'add_member' AND student_id = 1 ORDER BY id")
      .all<{ status: string; dedupe_key: string }>();
    expect(rows.results).toEqual([
      { status: 'cancelled', dedupe_key: `grpadd:${boys}:1:${TODAY}:retry${oldRow!.id}` },
      { status: 'pending', dedupe_key: `grpadd:${boys}:1:${TODAY}` },
    ]);
    const member = await B().prepare('SELECT add_queued_at FROM group_members WHERE student_id = 1').first<{ add_queued_at: string | null }>();
    expect(member?.add_queued_at).not.toBeNull();
    expect(await count(B(), "SELECT COUNT(*) AS c FROM wa_outbox WHERE job = 'add_member' AND student_id = 2")).toBe(1);
    expect(await count(B(), "SELECT COUNT(*) AS c FROM wa_outbox WHERE template_kind = 'group_invite' AND student_id = 2")).toBe(1);
  });
});
