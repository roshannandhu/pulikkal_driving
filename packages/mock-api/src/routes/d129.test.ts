import type {
  Alert,
  EpGrp03Response,
  EpGrp12DryRunResponse,
  EpGrp12RunResponse,
  EpGrp13DryRunResponse,
  EpGrp13RunResponse,
  Student,
  StudentListRow,
} from '@pulikkal/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { controls } from '../controls';
import { handle } from '../handle';
import { getStore, setRememberedUserEmail, setStoreClock } from '../store';

// D-129 (stage F30): who has joined, the wrong group, "Place waiting students" and "Bring in" in the mock.
// docs/17 §2.3 rule 14, docs/13 T-GRP-39 to T-GRP-55 and T-MOCK-09.
const CLOCK = '2026-12-20T04:30:00Z';
const as = (who: string, branch = 'pulikkal') => ({
  Authorization: `Bearer mock.${who}@test`,
  'X-Branch': branch,
});
const STAFF = as('staff.a');
const OWNER = as('owner');
const INSTRUCTOR = as('instructor.a');
const BOYS = 1;
const GIRLS = 2;
const branch = (slug = 'pulikkal') => getStore().branches.get(slug)!;
const sender = () => getStore().central.senders.find((s) => s.id === 1)!;

async function call(method: string, path: string, body?: unknown, headers: Record<string, string> = STAFF) {
  const res = await handle({ method, path, query: {}, headers, body });
  return res as { status: number; body: any }; // eslint-disable-line @typescript-eslint/no-explicit-any
}
const errorCode = (res: { body: any }) => res.body?.error?.code as string | undefined; // eslint-disable-line @typescript-eslint/no-explicit-any

const alerts = async (headers = STAFF) =>
  ((await call('GET', '/api/alerts', undefined, headers)).body as { items: Alert[] }).items;
const alertOf = async (code: string) => (await alerts()).find((a) => a.code === code);
const student = async (id: number) => ((await call('GET', `/api/students/${id}`)).body as { student: Student }).student;
const members = async (groupId: number) => ((await call('GET', `/api/groups/${groupId}`)).body as EpGrp03Response).members;
const place = (groupId: number, dryRun: boolean, headers = STAFF) =>
  call('POST', `/api/groups/${groupId}/place-waiting`, { dry_run: dryRun }, headers);
const bringIn = (groupId: number, dryRun: boolean, headers = STAFF) =>
  call('POST', `/api/groups/${groupId}/bring-in`, { dry_run: dryRun }, headers);
const activity = () => branch().activity.map((a) => a.action);
const invites = () => branch().outbox.filter((o) => o.template_kind === 'group_invite');

/** The sender's "Direct adds a day" (BR-WA-30): 0 makes the link the path (BR-GRP-04 step 3). */
const setAddsPerDay = (value: number) => {
  sender().adds_per_day = value;
};

/** A member row of the store, with the three timestamps and the error given. */
function putMember(
  groupId: number,
  studentId: number,
  patch: Partial<{
    invite_sent_at: string | null;
    wa_added_at: string | null;
    add_queued_at: string | null;
    add_error: 'refused' | 'not_admin' | 'failed' | null;
  }> = {},
) {
  const b = branch();
  b.groupMembers = b.groupMembers.filter((m) => m.student_id !== studentId);
  const row = {
    id: b.nextGroupMemberId++,
    group_id: groupId,
    student_id: studentId,
    source: 'manual' as const,
    added_at: CLOCK,
    added_by_name: 'Priya',
    invite_sent_at: null,
    wa_added_at: null,
    add_queued_at: null,
    add_error: null,
    ...patch,
  };
  b.groupMembers.push(row);
  return row;
}

let nextPhone = 9847088000;
/** EP-STU-02 as staff, enrolled on a date no batch period covers, so the student is in no group. */
async function enrolUnplaced(over: Record<string, unknown> = {}) {
  nextPhone += 1;
  const res = await call('POST', '/api/students', {
    category: 'learning_licence',
    name: `Waiting ${nextPhone}`,
    whatsapp: String(nextPhone),
    gender: 'male',
    dob: '2004-05-14',
    licence_class: 'LMV',
    enrol_date: '2027-03-01',
    ...over,
  });
  expect(res.status).toBe(200);
  return (res.body as { student: Student }).student;
}

beforeEach(() => {
  setStoreClock(() => new Date(CLOCK));
  setRememberedUserEmail(null);
  controls.set({ data: 'seed', speed: 'instant', offline: false, failNext: null });
  controls.reset();
});

describe('GENDER_REQUIRED on EP-GRP-05 (BR-GRP-05, T-GRP-39, D-129)', () => {
  it('refuses a student with no gender, names them, saves nothing, and accepts them once the gender is set', async () => {
    const before = branch().groupMembers.length;
    const alone = await call('POST', `/api/groups/${BOYS}/members`, { student_ids: [8] });
    expect(alone.status).toBe(422);
    expect(errorCode(alone)).toBe('GENDER_REQUIRED');
    const { name } = branch().students.find((s) => s.id === 8)!;
    expect(alone.body.error.message).toBe(`Set the gender of ${name} before adding them to a group.`);

    // The whole request is refused: A01 is not added either.
    const both = await call('POST', `/api/groups/${BOYS}/members`, { student_ids: [8, 1] });
    expect(errorCode(both)).toBe('GENDER_REQUIRED');
    expect(branch().groupMembers).toHaveLength(before);
    expect(branch().outbox.some((o) => o.student?.id === 1 && o.template_kind === 'group_invite')).toBe(false);

    expect((await call('PATCH', '/api/students/8', { gender: 'male' })).status).toBe(200);
    const ok = await call('POST', `/api/groups/${BOYS}/members`, { student_ids: [8] });
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ added: 1, moved: 0 });

    const instructor = await call('POST', `/api/groups/${BOYS}/members`, { student_ids: [1] }, INSTRUCTOR);
    expect(instructor.status).toBe(403);
  });

  it('names up to five students, then "and {k} more"', async () => {
    const created: number[] = [];
    for (let i = 0; i < 7; i += 1) {
      const s = await enrolUnplaced();
      branch().students.find((x) => x.id === s.id)!.gender = null;
      created.push(s.id);
    }
    const res = await call('POST', `/api/groups/${BOYS}/members`, { student_ids: created });
    expect(errorCode(res)).toBe('GENDER_REQUIRED');
    expect(res.body.error.message).toMatch(/^Set the gender of .+, .+, .+, .+, .+ and 2 more before adding them to a group\.$/);
  });
});

describe('the red "Wrong group" mark and the alert GROUP_WRONG_GENDER (BR-GRP-05, BR-GRP-17, T-GRP-40, T-GRP-41, D-129)', () => {
  it('keeps a girl added to the Boys group after the warning, marks her everywhere, counts her, and clears when she is moved', async () => {
    // The soft rule comes from "fail next" (docs/17 §2.3 rule 1); the repeat carries it in `confirm`.
    controls.set({ failNext: { on: 'save', code: 'CONFIRM_REQUIRED', soft: ['GENDER_MISMATCH'] } });
    const first = await call('POST', `/api/groups/${BOYS}/members`, { student_ids: [13] });
    expect(first.status).toBe(409);
    expect(first.body.error.confirm[0].code).toBe('GENDER_MISMATCH');
    expect(branch().groupMembers.some((m) => m.student_id === 13)).toBe(false);

    const second = await call('POST', `/api/groups/${BOYS}/members`, { student_ids: [13], confirm: ['GENDER_MISMATCH'] });
    expect(second.body).toEqual({ added: 1, moved: 0 });

    // A boy goes to the Boys group: no mark.
    await call('POST', `/api/groups/${BOYS}/members`, { student_ids: [1] });
    const boys = await members(BOYS);
    expect(boys.find((m) => m.student.id === 13)?.wrong_gender).toBe(true);
    expect(boys.find((m) => m.student.id === 1)?.wrong_gender).toBe(false);
    expect((await student(13)).group).toMatchObject({ id: BOYS, wrong_gender: true });
    const rows = ((await call('GET', '/api/students')).body as { items: StudentListRow[] }).items;
    expect(rows.find((r) => r.id === 13)?.group).toMatchObject({ id: BOYS, wrong_gender: true });
    expect(rows.find((r) => r.id === 1)?.group).toMatchObject({ id: BOYS, wrong_gender: false });

    // One girl counts. The archived student, the past student and the member of an archived group do not.
    const left = await enrolUnplaced({ gender: 'female' });
    expect((await call('POST', `/api/students/${left.id}/archive`, { reason: 'Left the school' })).status).toBe(200);
    putMember(BOYS, left.id);
    putMember(BOYS, 15);
    const archivedGroup = await call('POST', '/api/groups/batch', {
      start_date: '2027-06-01',
      end_date: '2027-06-30',
      male_invite_link: 'https://chat.whatsapp.com/jun-boys',
      female_invite_link: 'https://chat.whatsapp.com/jun-girls',
    });
    const [junBoys] = (archivedGroup.body as { groups: { id: number }[] }).groups;
    putMember(junBoys.id, 6);
    await call('PATCH', `/api/groups/${junBoys.id}`, { archived: true });
    const wrong = (await alerts()).find((a) => a.code === 'GROUP_WRONG_GENDER');
    expect(wrong).toMatchObject({
      level: 'warning',
      count: 1,
      message: '1 student is in a group of the other gender.',
      link: '/b/pulikkal/groups',
    });
    expect((await alerts(OWNER)).some((a) => a.code === 'GROUP_WRONG_GENDER')).toBe(true);
    expect((await call('GET', '/api/alerts', undefined, INSTRUCTOR)).status).toBe(403);
    expect((await call('GET', '/api/alerts', undefined, as('vehicle.a'))).status).toBe(403);

    // Moved to the Girls group, the mark and the alert are gone.
    const moved = await call('POST', `/api/groups/${GIRLS}/members`, { student_ids: [13] });
    expect(moved.body).toEqual({ added: 0, moved: 1 });
    expect((await student(13)).group).toMatchObject({ id: GIRLS, wrong_gender: false });
    expect(await alertOf('GROUP_WRONG_GENDER')).toBeUndefined();
  });

  it('counts "2 students" in the plural', async () => {
    putMember(BOYS, 13);
    putMember(BOYS, 6);
    expect((await alertOf('GROUP_WRONG_GENDER'))?.message).toBe('2 students are in a group of the other gender.');
  });
});

describe('group_mismatch in the answer of EP-STU-04 (BR-GRP-17, T-GRP-42, D-129)', () => {
  it('names the current group and the suggested one, and moves nobody', async () => {
    // S: a boy of the Boys group whose enrolment date December holds. T: another whose date no Girls group holds.
    const s = await enrolUnplaced({ enrol_date: '2026-12-10' });
    putMember(BOYS, s.id);
    const t = await enrolUnplaced({ enrol_date: '2027-03-01' });
    putMember(BOYS, t.id);

    const forS = await call('PATCH', `/api/students/${s.id}`, { gender: 'female' });
    expect(forS.status).toBe(200);
    expect(forS.body.group_mismatch).toEqual({
      current: { id: BOYS, name: 'Pulikkal Boys Dec 2026' },
      suggested: { id: GIRLS, name: 'Pulikkal Girls Dec 2026' },
    });
    expect(forS.body.student.group).toMatchObject({ id: BOYS, wrong_gender: true });

    const forT = await call('PATCH', `/api/students/${t.id}`, { gender: 'female' });
    expect(forT.body.group_mismatch).toEqual({ current: { id: BOYS, name: 'Pulikkal Boys Dec 2026' }, suggested: null });

    // U is in no group; V is in the group of her gender and only changes her name.
    const u = await enrolUnplaced();
    expect((await call('PATCH', `/api/students/${u.id}`, { gender: 'female' })).body.group_mismatch).toBeNull();
    expect((await call('PATCH', '/api/students/3', { name: 'Sneha K' })).body.group_mismatch).toBeNull();
    // The same gender again changes nothing.
    expect((await call('PATCH', `/api/students/${s.id}`, { gender: 'female' })).body.group_mismatch).toBeNull();

    expect(branch().groupMembers.find((m) => m.student_id === s.id)?.group_id).toBe(BOYS);
    expect(branch().groupMembers.find((m) => m.student_id === t.id)?.group_id).toBe(BOYS);
    expect((await alertOf('GROUP_WRONG_GENDER'))?.count).toBe(2);

    // "Move to {suggested}?" is EP-GRP-05 for the suggested group, and clears the mark.
    expect((await call('POST', `/api/groups/${GIRLS}/members`, { student_ids: [s.id] })).body).toEqual({ added: 0, moved: 1 });
    expect((await alertOf('GROUP_WRONG_GENDER'))?.count).toBe(1);
    expect(activity()).toContain('student.update');
  });
});

describe('EP-GRP-12 "Place waiting students" (BR-GRP-15, T-GRP-43, T-GRP-44, D-129)', () => {
  it('lists the waiting students of the group gender oldest first, places them with the link, and never takes the others', async () => {
    setAddsPerDay(0);
    // At the seed the current boys in no group are A01, A05, A07, A11 and A12 (A02 is a member, A09 is
    // archived, A14 and A16 are past). A08 has no gender and is never taken.
    const dry = await place(BOYS, true);
    expect(dry.status).toBe(200);
    const list = dry.body as EpGrp12DryRunResponse;
    expect(list.count).toBe(5);
    expect(list.students.map((s) => s.id).sort((a, b) => a - b)).toEqual([1, 5, 7, 11, 12]);
    const dates = list.students.map((s) => branch().students.find((x) => x.id === s.id)!.enrol_date);
    expect(dates).toEqual([...dates].sort());
    expect(branch().groupMembers.some((m) => m.student_id === 7)).toBe(false);

    const invitesBefore = invites().length;
    const real = await place(BOYS, false);
    expect(real.status).toBe(200);
    const done = real.body as EpGrp12RunResponse;
    // A11 is not on WhatsApp, so the software cannot reach them (BR-GRP-04 step 2).
    expect(done).toEqual({
      placed: 5,
      steps: { adding: 0, link_sent: 4, waiting_for_group: 0, limit_reached: 0, needs_staff: 1, in_group: 0 },
      remaining: 0,
    });
    const placed = branch().groupMembers.filter((m) => m.group_id === BOYS && m.source === 'manual');
    expect(placed.map((m) => m.student_id).sort((a, b) => a - b)).toEqual([1, 5, 7, 11, 12]);
    expect(placed.filter((m) => m.invite_sent_at !== null)).toHaveLength(4);
    expect(invites().length).toBe(invitesBefore + 4);
    expect(activity().filter((a) => a === 'group.place_waiting')).toHaveLength(1);

    expect((await place(BOYS, false)).body).toMatchObject({ placed: 0, remaining: 0 });
    // The Girls group takes the two girls in no group, and never A08.
    const girls = (await place(GIRLS, false)).body as EpGrp12RunResponse;
    expect(girls.placed).toBe(2);
    expect(branch().groupMembers.some((m) => m.student_id === 8)).toBe(false);
  });

  it('takes at most 200 in a call, and says how many still wait', async () => {
    setAddsPerDay(0);
    for (let i = 0; i < 205; i += 1) await enrolUnplaced();
    const dry = (await place(BOYS, true)).body as EpGrp12DryRunResponse;
    expect(dry.count).toBe(210);
    expect(dry.students).toHaveLength(200);
    const first = (await place(BOYS, false)).body as EpGrp12RunResponse;
    expect(first).toMatchObject({ placed: 200, remaining: 10 });
    const second = (await place(BOYS, false)).body as EpGrp12RunResponse;
    expect(second).toMatchObject({ placed: 10, remaining: 0 });
    expect(activity().filter((a) => a === 'group.place_waiting')).toHaveLength(2);
  });

  it('answers WRONG_STATUS for an archived group, VALIDATION for a bad body and FORBIDDEN for an instructor', async () => {
    await call('PATCH', `/api/groups/${BOYS}`, { archived: true });
    const archived = await place(BOYS, false);
    expect(archived.status).toBe(409);
    expect(errorCode(archived)).toBe('WRONG_STATUS');
    expect(branch().groupMembers.some((m) => m.student_id === 1)).toBe(false);

    expect((await call('POST', `/api/groups/${GIRLS}/place-waiting`, {})).status).toBe(400);
    expect((await call('POST', `/api/groups/${GIRLS}/place-waiting`, { dry_run: 'yes' })).status).toBe(400);
    expect((await call('POST', `/api/groups/${GIRLS}/place-waiting`, { dry_run: true, extra: 1 })).status).toBe(400);
    expect((await place(GIRLS, true, INSTRUCTOR)).status).toBe(403);
    expect((await place(GIRLS, true, as('vehicle.a'))).status).toBe(403);
    expect((await place(99, true)).status).toBe(404);
  });
});

describe('EP-GRP-13 "Bring in" (BR-GRP-16, T-GRP-45 to T-GRP-48, D-129)', () => {
  it('sends the link to the members who have not joined, skips who it cannot reach, and sends it again on a new day', async () => {
    setAddsPerDay(0);
    // A03 is in the group and A10 is marked Do not message (the seed). A is To add, B was sent the link
    // yesterday, E is being added, H is not on WhatsApp, I is archived. A04 is case C, "link sent today":
    // the seed's own link for A04 is a day old (T-E2E-33 needs it so), so it is set to today here.
    const a04 = branch().groupMembers.find((m) => m.student_id === 4);
    if (a04) a04.invite_sent_at = CLOCK;
    putMember(GIRLS, 6);
    putMember(GIRLS, 13, { invite_sent_at: '2026-12-19T04:30:00Z' });
    putMember(GIRLS, 15, { add_queued_at: CLOCK });
    putMember(GIRLS, 11);
    putMember(GIRLS, 9);

    const dry = await bringIn(GIRLS, true);
    expect(dry.status).toBe(200);
    const list = dry.body as EpGrp13DryRunResponse;
    expect(list.adds).toEqual([]);
    expect(list.links.map((s) => s.id)).toEqual([6, 13]);
    expect(list.skipped.map((s) => [s.student.id, s.reason])).toEqual([
      [4, 'already_today'],
      [10, 'needs_staff'],
      [11, 'needs_staff'],
      [9, 'needs_staff'],
    ]);
    expect(list.remaining).toBe(0);
    expect(list.estimate.count).toBe(2);
    // The dry run writes nothing.
    const invitesBefore = invites().length;
    expect(branch().groupMembers.find((m) => m.student_id === 6)?.invite_sent_at).toBeNull();

    const real = (await bringIn(GIRLS, false)).body as EpGrp13RunResponse;
    expect(real).toMatchObject({ adds_queued: 0, links_queued: 2, remaining: 0 });
    expect(real.skipped).toHaveLength(4);
    expect(invites().length).toBe(invitesBefore + 2);
    expect(branch().groupMembers.find((m) => m.student_id === 6)?.invite_sent_at).not.toBeNull();
    expect(activity().filter((a) => a === 'group.bring_in')).toHaveLength(1);

    // At once again: nobody is sent a second link on the same business date.
    const again = (await bringIn(GIRLS, false)).body as EpGrp13RunResponse;
    expect(again.links_queued).toBe(0);
    expect(again.skipped.filter((s) => s.reason === 'already_today').map((s) => s.student.id)).toEqual([4, 6, 13]);
    expect(invites().length).toBe(invitesBefore + 2);

    // The next day the three who have not joined are sent the link again.
    setStoreClock(() => new Date('2026-12-21T04:30:00Z'));
    const next = (await bringIn(GIRLS, false)).body as EpGrp13RunResponse;
    expect(next.links_queued).toBe(3);
  });

  it('adds directly while the day has adds left and falls back to the link when it is used up or the last add failed', async () => {
    sender().adds_per_day = 2;
    sender().added_today = 1;
    putMember(BOYS, 1);
    putMember(BOYS, 5, { add_error: 'refused', invite_sent_at: '2026-12-19T04:30:00Z' });
    putMember(BOYS, 7);
    putMember(BOYS, 12);
    putMember(BOYS, 14);

    const dry = (await bringIn(BOYS, true)).body as EpGrp13DryRunResponse;
    expect(dry.adds.map((s) => s.id)).toEqual([1]);
    expect(dry.links.map((s) => s.id)).toEqual([5, 7, 12, 14]);
    expect(dry.skipped).toEqual([]);
    // The dry run raises no count.
    expect(sender().added_today).toBe(1);

    const real = (await bringIn(BOYS, false)).body as EpGrp13RunResponse;
    expect(real).toMatchObject({ adds_queued: 1, links_queued: 4, remaining: 0 });
    expect(real.skipped).toEqual([]);
    expect(sender().added_today).toBe(2);
    const first = branch().groupMembers.find((m) => m.student_id === 1)!;
    expect(first.add_queued_at).not.toBeNull();
    expect(branch().groupMembers.find((m) => m.student_id === 5)?.add_error).toBe('refused');
  });

  it('queues at most 200 in a call, counting only the members it queued', async () => {
    setAddsPerDay(0);
    const b = branch();
    const model = b.students.find((s) => s.id === 1)!;
    for (let i = 0; i < 250; i += 1) {
      const id = b.nextStudentId++;
      b.students.push({
        ...structuredClone(model),
        id,
        code: `PLK-9${String(id).padStart(4, '0')}`,
        whatsapp: String(9847100000 + i),
        wa_blocked: i < 30,
      });
      putMember(BOYS, id);
    }
    const first = (await bringIn(BOYS, false)).body as EpGrp13RunResponse;
    expect(first.links_queued).toBe(200);
    expect(first.skipped).toHaveLength(30);
    expect(first.skipped.every((s) => s.reason === 'needs_staff')).toBe(true);
    expect(first.remaining).toBe(20);

    const second = (await bringIn(BOYS, false)).body as EpGrp13RunResponse;
    expect(second.links_queued).toBe(20);
    expect(second.skipped.filter((s) => s.reason === 'already_today')).toHaveLength(200);
    expect(second.skipped.filter((s) => s.reason === 'needs_staff')).toHaveLength(30);
    expect(second.remaining).toBe(0);
  });

  it('answers GROUP_NOT_READY, WA_NO_SENDER, WRONG_STATUS, FORBIDDEN and VALIDATION and writes nothing', async () => {
    const b = branch();
    b.groups.push({
      id: 50, name: 'Old group', gender: 'male', start_date: '2026-01-01', end_date: '2026-01-31', wa_status: 'pending',
      invite_link: null, wa_error: null, members_checked_at: null, archived: false, created_at: CLOCK,
    });
    const before = { members: b.groupMembers.length, outbox: b.outbox.length, activity: b.activity.length };
    for (const dryRun of [true, false]) {
      const pending = await bringIn(50, dryRun);
      expect([pending.status, errorCode(pending)]).toEqual([422, 'GROUP_NOT_READY']);
    }

    const b2 = branch('branch2');
    b2.groups.push({
      id: 1, name: 'Branch 2 Boys', gender: 'male', start_date: '2026-12-01', end_date: '2026-12-31', wa_status: 'manual',
      invite_link: 'https://chat.whatsapp.com/b2', wa_error: null, members_checked_at: null, archived: false, created_at: CLOCK,
    });
    const noSender = await bringIn(1, false, as('staff.b', 'branch2'));
    expect([noSender.status, errorCode(noSender)]).toEqual([422, 'WA_NO_SENDER']);

    await call('PATCH', `/api/groups/${GIRLS}`, { archived: true });
    const archived = await bringIn(GIRLS, true);
    expect([archived.status, errorCode(archived)]).toEqual([409, 'WRONG_STATUS']);

    expect((await bringIn(BOYS, true, INSTRUCTOR)).status).toBe(403);
    expect((await call('POST', `/api/groups/${BOYS}/bring-in`, {})).status).toBe(400);
    expect((await call('POST', `/api/groups/${BOYS}/bring-in`, { dry_run: true, extra: 1 })).status).toBe(400);
    expect({ members: b.groupMembers.length, outbox: b.outbox.length, activity: b.activity.length }).toEqual({
      members: before.members,
      outbox: before.outbox,
      activity: before.activity + 1, // the archiving of the Girls group
    });
  });
});

describe('the chip of a student and of a member (BR-GRP-17, T-GRP-49, D-129)', () => {
  it('gives each student one state, null for no group, and nothing to an instructor', async () => {
    putMember(BOYS, 1, { wa_added_at: CLOCK });
    putMember(BOYS, 5, { add_queued_at: CLOCK });
    putMember(BOYS, 7, { invite_sent_at: CLOCK });
    putMember(BOYS, 12);
    const rows = ((await call('GET', '/api/students')).body as { items: StudentListRow[] }).items;
    const state = (id: number) => rows.find((r) => r.id === id)?.group?.state ?? null;
    expect([1, 5, 7, 12].map(state)).toEqual(['in_group', 'adding', 'link_sent', 'to_add']);
    // A06 is in no group; A08 is in no group and has no gender (the screen says "Set gender").
    expect(rows.find((r) => r.id === 6)?.group).toBeNull();
    expect(rows.find((r) => r.id === 8)).toMatchObject({ group: null, gender: null });
    expect((await student(7)).group?.state).toBe('link_sent');
    expect((await members(BOYS)).map((m) => [m.student.id, m.state])).toEqual(
      expect.arrayContaining([[1, 'in_group'], [5, 'adding'], [7, 'link_sent'], [12, 'to_add']]),
    );

    // The instructor's list has no group (StudentLite), and a past student (A14) is FORBIDDEN (D-136).
    const own = ((await call('GET', '/api/students', undefined, INSTRUCTOR)).body as { items: Record<string, unknown>[] }).items;
    expect(own.length).toBeGreaterThan(0);
    expect(own.every((r) => !('group' in r))).toBe(true);
    expect((await call('GET', '/api/students/14', undefined, INSTRUCTOR)).status).toBe(403);
    expect((await call('GET', '/api/students/7', undefined, INSTRUCTOR)).body.student).not.toHaveProperty('group');
    expect((await call('GET', '/api/students/2', undefined, INSTRUCTOR)).body.student).not.toHaveProperty('group');
  });
});

describe('the alerts GROUP_TO_ADD and STUDENT_NO_GROUP (BR-DSH-07, T-GRP-50, T-GRP-51, D-129)', () => {
  it('counts the members who have not joined, with the link of the one group or of the groups screen', async () => {
    setAddsPerDay(0);
    const seed = await alertOf('GROUP_TO_ADD');
    expect(seed).toMatchObject({
      level: 'info',
      count: 2,
      message: '2 students have not joined their WhatsApp group.',
      link: '/b/pulikkal/groups/2',
    });

    await call('POST', `/api/groups/${GIRLS}/members/mark-added`, { student_ids: [10], added: true });
    expect(await alertOf('GROUP_TO_ADD')).toMatchObject({ count: 1, message: '1 student has not joined their WhatsApp group.' });

    // W is sent the link of the Boys group and has not joined: two groups now, so the groups screen.
    await call('POST', `/api/groups/${BOYS}/members`, { student_ids: [1] });
    expect(await alertOf('GROUP_TO_ADD')).toMatchObject({ count: 2, link: '/b/pulikkal/groups' });

    // A member whose add is queued is not counted.
    putMember(BOYS, 1, { add_queued_at: CLOCK });
    expect((await alertOf('GROUP_TO_ADD'))?.count).toBe(1);
  });

  it('adds "{k} need their gender set first" to STUDENT_NO_GROUP while a student in no group has no gender', async () => {
    const withGender = await alertOf('STUDENT_NO_GROUP');
    expect(withGender).toMatchObject({
      level: 'info',
      count: 8,
      message: '8 current students are not in a WhatsApp group. 1 needs their gender set first.',
      link: '/b/pulikkal/students?group_id=none',
    });
    await call('PATCH', '/api/students/8', { gender: 'female' });
    expect((await alertOf('STUDENT_NO_GROUP'))?.message).toBe('8 current students are not in a WhatsApp group.');
  });
});

describe('the setting groups.auto_check (T-GRP-53, D-129)', () => {
  const pattern = '{branch} {gender} {month} {year}';

  it('is false at the seed, saved by the Super Admin only, and left out means false', async () => {
    const read = async () => ((await call('GET', '/api/settings')).body as { groups: { auto_check?: boolean } }).groups;
    expect((await read()).auto_check).toBe(false);

    expect((await call('PUT', '/api/settings/groups', { name_pattern: pattern, auto_check: true })).status).toBe(403);
    const saved = await call('PUT', '/api/settings/groups', { name_pattern: pattern, auto_check: true }, OWNER);
    expect(saved.status).toBe(200);
    expect(saved.body).toEqual({ name_pattern: pattern, auto_check: true });
    expect((await read()).auto_check).toBe(true);
    const row = branch().activity.find((a) => a.action === 'settings.update');
    expect(row?.before).toMatchObject({ groups: { auto_check: false } });
    expect(row?.after).toMatchObject({ groups: { auto_check: true } });

    expect((await call('PUT', '/api/settings/groups', { name_pattern: pattern, auto_check: 'yes' }, OWNER)).status).toBe(400);
    expect((await call('PUT', '/api/settings/groups', { name_pattern: pattern }, OWNER)).status).toBe(200);
    expect((await read()).auto_check).toBe(false);
  });

  it('runs nothing by itself: no check job and no push appear (docs/17 §2.3 rule 4)', async () => {
    await call('PUT', '/api/settings/groups', { name_pattern: pattern, auto_check: true }, OWNER);
    setStoreClock(() => new Date('2026-12-21T04:30:00Z'));
    await call('GET', '/api/alerts');
    expect(branch().groups.every((g) => g.members_checked_at === null)).toBe(true);
    expect(activity()).not.toContain('group.members_checked');
  });
});

describe('the sample data of the demo data set (docs/17 §2.5, D-129)', () => {
  it('shows a link sent and not joined, a wrong group and a student with no gender; the seed shows no wrong group', async () => {
    for (const [dataset, expectWrong] of [['seed', false], ['demo', true]] as const) {
      controls.set({ data: dataset });
      controls.reset();
      const rows = ((await call('GET', '/api/students')).body as { items: StudentListRow[] }).items;
      expect(rows.find((r) => r.id === 4)?.group).toMatchObject({ state: 'link_sent', wrong_gender: false });
      expect(rows.find((r) => r.id === 8)).toMatchObject({ gender: null, group: null });
      expect(rows.some((r) => r.group?.wrong_gender === true)).toBe(expectWrong);
      expect((await alertOf('GROUP_WRONG_GENDER')) !== undefined).toBe(expectWrong);
    }
  });
});
