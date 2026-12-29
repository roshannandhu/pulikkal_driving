import {
  epGrp01QuerySchema,
  epGrp01ResponseSchema,
  epGrp02RequestSchema,
  epGrp02ResponseSchema,
  epGrp03ResponseSchema,
  epGrp04RequestSchema,
  epGrp04ResponseSchema,
  epGrp05RequestSchema,
  epGrp05ResponseSchema,
  epGrp08RequestSchema,
  epGrp08ResponseSchema,
  epGrp09RequestSchema,
  epGrp09ResponseSchema,
  epGrp10RequestSchema,
  epGrp10ResponseSchema,
  epGrp11ResponseSchema,
  epGrp12RequestSchema,
  epGrp12ResponseSchema,
  epGrp13RequestSchema,
  epGrp13ResponseSchema,
  errorMessage,
  errorStatus,
  genderRequiredMessage,
  isGroupUsable,
  todayIST,
  type EpGrp01Query,
  type EpGrp02Request,
  type EpGrp04Request,
  type EpGrp05Request,
  type EpGrp08Request,
  type EpGrp09Request,
  type EpGrp10Request,
  type BringInSkip,
  type EpGrp10Response,
  type EpGrp12Request,
  type EpGrp13Request,
  type ErrorCode,
  type GroupGender,
  type GroupMember,
  type GroupStep,
  type StudentRef,
} from '@pulikkal/shared';
import {
  addGroupMember,
  branchSender,
  bringWaitingIn,
  findStudentRaw,
  hasNotJoined,
  hydrateStudent,
  mockEstimate,
  queueGroupInvites,
  resolveGroupView,
  toGroupMember,
  toStudentRef,
} from '../derive';
import type { StoredGroup } from '../seed';
import { appendBranchActivity, type BranchStore } from '../store';
import { MockHttpError, type RouteEntry } from './types';

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

function parsePositiveId(raw: string, field = 'id'): number {
  if (!/^[1-9]\d*$/.test(raw)) {
    throw new MockHttpError({
      status: errorStatus('VALIDATION'),
      code: 'VALIDATION',
      message: errorMessage('VALIDATION'),
      fields: { [field]: 'Invalid ID' },
    });
  }
  return Number(raw);
}

function notFound(): MockHttpError {
  return new MockHttpError({
    status: errorStatus('NOT_FOUND'),
    code: 'NOT_FOUND',
    message: errorMessage('NOT_FOUND'),
  });
}

// At most 200 students are placed, and at most 200 members are queued, in one call (BR-GRP-15, BR-GRP-16).
const CALL_CAP = 200;

function ruleError(code: ErrorCode): MockHttpError {
  return new MockHttpError({ status: errorStatus(code), code, message: errorMessage(code) });
}

function findGroupOrThrow(branch: BranchStore, id: number): StoredGroup {
  const group = branch.groups.find((g) => g.id === id);
  if (!group) throw notFound();
  return group;
}

function buildGroupName(pattern: string, shortName: string, gender: GroupGender, startDate: string): string {
  const [year, month] = startDate.split('-');
  const monthShort = SHORT_MONTHS[Number(month) - 1] ?? '';
  return pattern
    .replaceAll('{branch}', shortName)
    .replaceAll('{gender}', gender === 'male' ? 'Boys' : 'Girls')
    .replaceAll('{month}', monthShort)
    .replaceAll('{year}', year ?? '');
}

export const groupRoutes: RouteEntry[] = [
  {
    ep: 'EP-GRP-01',
    method: 'GET',
    path: '/api/groups',
    branchScoped: true,
    query: epGrp01QuerySchema,
    response: epGrp01ResponseSchema,
    run({ query, branch, store, now }) {
      const b = branch!;
      const q = query as EpGrp01Query;
      const showArchived = q.archived === 'yes';
      const items = b.groups
        .filter((g) => showArchived || !g.archived)
        .sort((a, c) => c.start_date.localeCompare(a.start_date) || a.id - c.id)
        .map((g) => resolveGroupView(b, g, now, store));
      const memberIds = new Set(b.groupMembers.map((m) => m.student_id));
      // BR-GRP-03, BR-STU-15 (D-113): current students in no group; a past student has no need of one.
      const unplaced = b.students.filter(
        (s) => s.status === 'active' && !memberIds.has(s.id) && !hydrateStudent(b, s).past,
      ).length;
      return { items, unplaced };
    },
  },
  {
    ep: 'EP-GRP-02',
    method: 'POST',
    path: '/api/groups/batch',
    branchScoped: true,
    request: epGrp02RequestSchema,
    response: epGrp02ResponseSchema,
    run({ body, branch, store, user, now, client }) {
      const b = branch!;
      const req = body as EpGrp02Request;
      const pattern = b.settings.groups.name_pattern;
      const shortName = b.settings.profile.short_name;
      const actorName = user?.name ?? 'System';
      const createdAt = now.toISOString();
      // BR-GRP-01 (D-113): both links are given and both groups are `manual` at once.
      const male: StoredGroup = {
        id: b.nextGroupId++,
        name: buildGroupName(pattern, shortName, 'male', req.start_date),
        gender: 'male',
        start_date: req.start_date,
        end_date: req.end_date,
        wa_status: 'manual',
        invite_link: req.male_invite_link,
        wa_error: null,
        members_checked_at: null,
        archived: false,
        created_at: createdAt,
      };
      const female: StoredGroup = {
        id: b.nextGroupId++,
        name: buildGroupName(pattern, shortName, 'female', req.start_date),
        gender: 'female',
        start_date: req.start_date,
        end_date: req.end_date,
        wa_status: 'manual',
        invite_link: req.female_invite_link,
        wa_error: null,
        members_checked_at: null,
        archived: false,
        created_at: createdAt,
      };
      b.groups.push(male, female);

      // BR-GRP-08 (D-113): place current students, in no group, whose enrolment date is inside the period.
      const memberIds = new Set(b.groupMembers.map((m) => m.student_id));
      let placed = 0;
      for (const student of b.students) {
        if (student.status !== 'active') continue;
        if (memberIds.has(student.id)) continue;
        if (hydrateStudent(b, student).past) continue;
        if (student.gender !== 'male' && student.gender !== 'female') continue;
        if (student.enrol_date < req.start_date || student.enrol_date > req.end_date) continue;
        const target = student.gender === 'male' ? male : female;
        addGroupMember(b, store, target.id, student.id, 'enrolment', now, actorName);
        memberIds.add(student.id);
        placed += 1;
      }

      appendBranchActivity(b, {
        actor: user,
        action: 'group.batch_create',
        entity: 'groups',
        entity_id: male.id,
        summary: `Created batch period ${req.start_date} to ${req.end_date} with ${male.name} and ${female.name}`,
        after: { start_date: req.start_date, end_date: req.end_date, placed },
        client,
      });

      return {
        groups: [resolveGroupView(b, male, now, store), resolveGroupView(b, female, now, store)],
        placed,
      };
    },
  },
  {
    ep: 'EP-GRP-03',
    method: 'GET',
    path: '/api/groups/:id',
    branchScoped: true,
    response: epGrp03ResponseSchema,
    run({ params, branch, store, now }) {
      const b = branch!;
      const group = findGroupOrThrow(b, parsePositiveId(params.id));
      const view = resolveGroupView(b, group, now, store);
      const members = b.groupMembers
        .filter((m) => m.group_id === group.id)
        .sort((a, c) => a.id - c.id)
        .map((m) => toGroupMember(b, m))
        .filter((m): m is GroupMember => m !== null);
      return { group: view, members };
    },
  },
  {
    ep: 'EP-GRP-04',
    method: 'PATCH',
    path: '/api/groups/:id',
    branchScoped: true,
    request: epGrp04RequestSchema,
    response: epGrp04ResponseSchema,
    run({ params, body, branch, store, user, now, client }) {
      const b = branch!;
      const group = findGroupOrThrow(b, parsePositiveId(params.id));
      const req = body as EpGrp04Request;
      const before: Record<string, unknown> = {};
      let broughtIn = 0;
      const after: Record<string, unknown> = {};

      if (req.name !== undefined) {
        before.name = group.name;
        after.name = req.name;
        group.name = req.name;
      }
      if (req.start_date !== undefined) {
        before.start_date = group.start_date;
        after.start_date = req.start_date;
        group.start_date = req.start_date;
      }
      if (req.end_date !== undefined) {
        before.end_date = group.end_date;
        after.end_date = req.end_date;
        group.end_date = req.end_date;
      }
      if (req.archived !== undefined) {
        before.archived = group.archived;
        after.archived = req.archived;
        group.archived = req.archived;
      }
      if (req.invite_link !== undefined) {
        before.invite_link = group.invite_link;
        after.invite_link = req.invite_link;
        group.invite_link = req.invite_link;
        if (req.invite_link !== null) {
          group.wa_status = 'manual';
          group.wa_error = null;
          after.wa_status = 'manual';
          // BR-GRP-04, D-103: the members who need a person are brought in now (added, or sent the link).
          broughtIn = bringWaitingIn(b, store, group, user?.name ?? null);
          after.brought_in = broughtIn;
        }
      }

      appendBranchActivity(b, {
        actor: user,
        action: 'group.update',
        entity: 'groups',
        entity_id: group.id,
        summary: `Updated group ${group.name}`,
        before,
        after,
        client,
      });

      return { group: resolveGroupView(b, group, now, store), brought_in: broughtIn };
    },
  },
  {
    ep: 'EP-GRP-05',
    method: 'POST',
    path: '/api/groups/:id/members',
    branchScoped: true,
    request: epGrp05RequestSchema,
    response: epGrp05ResponseSchema,
    run({ params, body, branch, store, user, now, client }) {
      const b = branch!;
      const group = findGroupOrThrow(b, parsePositiveId(params.id));
      const req = body as EpGrp05Request;
      const actorName = user?.name ?? 'Staff';
      let added = 0;
      let moved = 0;

      // BR-GRP-05, D-129: a student with no gender can never be added or moved into a group. The whole
      // request is refused and nothing is saved.
      const noGender = [...new Set(req.student_ids)]
        .map((studentId) => b.students.find((s) => s.id === studentId))
        .filter((s): s is NonNullable<typeof s> => s !== undefined && s.gender === null);
      if (noGender.length > 0) {
        throw new MockHttpError({
          status: errorStatus('GENDER_REQUIRED'),
          code: 'GENDER_REQUIRED',
          message: genderRequiredMessage(noGender.map((s) => s.name)),
        });
      }

      for (const studentId of req.student_ids) {
        const student = b.students.find((s) => s.id === studentId);
        if (!student) continue;
        const existing = b.groupMembers.find((m) => m.student_id === studentId);
        if (existing?.group_id === group.id) continue;
        if (existing) {
          // A moved member is "To add" again in the new group (BR-GRP-05).
          b.groupMembers = b.groupMembers.filter((m) => m !== existing);
          addGroupMember(b, store, group.id, studentId, 'manual', now, actorName);
          moved += 1;
        } else {
          addGroupMember(b, store, group.id, studentId, 'manual', now, actorName);
          added += 1;
        }
      }

      const view = resolveGroupView(b, group, now, store);
      appendBranchActivity(b, {
        actor: user,
        action: 'group.members_add',
        entity: 'groups',
        entity_id: group.id,
        summary: `Added ${added + moved} member(s) to ${view.name}`,
        after: { added, moved },
        client,
      });

      return { added, moved };
    },
  },
  {
    ep: 'EP-GRP-06',
    method: 'DELETE',
    path: '/api/groups/:id/members/:studentId',
    branchScoped: true,
    status: 204,
    run({ params, branch, user, client }) {
      const b = branch!;
      const group = findGroupOrThrow(b, parsePositiveId(params.id));
      const studentId = parsePositiveId(params.studentId, 'studentId');
      const index = b.groupMembers.findIndex(
        (m) => m.group_id === group.id && m.student_id === studentId,
      );
      if (index === -1) throw notFound();
      b.groupMembers.splice(index, 1);
      const student = b.students.find((s) => s.id === studentId);
      appendBranchActivity(b, {
        actor: user,
        action: 'group.member_remove',
        entity: 'groups',
        entity_id: group.id,
        summary: `Removed ${student?.name ?? `student ${studentId}`} from ${group.name}`,
        after: { student_id: studentId },
        client,
      });
    },
  },
  {
    ep: 'EP-GRP-08',
    method: 'POST',
    path: '/api/groups/:id/send-invites',
    branchScoped: true,
    request: epGrp08RequestSchema,
    response: epGrp08ResponseSchema,
    run({ params, body, branch, user, store, client }) {
      const b = branch!;
      const group = findGroupOrThrow(b, parsePositiveId(params.id));
      const req = body as EpGrp08Request;
      const wanted = new Set(req.student_ids);
      const audience = b.groupMembers
        .filter((m) => m.group_id === group.id && wanted.has(m.student_id))
        .sort((a, c) => a.id - c.id);

      const result = queueGroupInvites(b, store, group, audience, user?.name ?? null, req.dry_run);
      if (!req.dry_run) {
        appendBranchActivity(b, {
          actor: user,
          action: 'group.send_invites',
          entity: 'groups',
          entity_id: group.id,
          summary: `Queued ${result.queued} invite link(s) for ${group.name}`,
          after: { queued: result.queued, skipped: result.skipped.length },
          client,
        });
      }
      return result;
    },
  },
  {
    ep: 'EP-GRP-09',
    method: 'POST',
    path: '/api/groups/:id/members/mark-added',
    branchScoped: true,
    request: epGrp09RequestSchema,
    response: epGrp09ResponseSchema,
    run({ params, body, branch, store, user, now, client }) {
      const b = branch!;
      const group = findGroupOrThrow(b, parsePositiveId(params.id));
      const req = body as EpGrp09Request;
      const members = b.groupMembers.filter((m) => m.group_id === group.id);
      const wanted = new Set(req.student_ids);
      // BR-GRP-11: a student who is not a member of this group cannot be marked.
      for (const id of wanted) {
        if (!members.some((m) => m.student_id === id)) {
          throw new MockHttpError({
            status: errorStatus('VALIDATION'),
            code: 'VALIDATION',
            message: errorMessage('VALIDATION'),
            fields: { student_ids: 'Choose students who are in this group.' },
          });
        }
      }
      let marked = 0;
      for (const member of members) {
        if (!wanted.has(member.student_id)) continue;
        if (req.added) {
          // A repeat keeps the first time. A queued add has nothing left to do (BR-GRP-11).
          member.wa_added_at ??= now.toISOString();
          member.add_queued_at = null;
          member.add_error = null;
        } else {
          member.wa_added_at = null;
        }
        marked += 1;
      }

      appendBranchActivity(b, {
        actor: user,
        action: 'group.members_marked',
        entity: 'groups',
        entity_id: group.id,
        summary: `${req.added ? 'Marked' : 'Unmarked'} ${marked} member(s) as added in ${group.name}`,
        after: { count: marked, added: req.added },
        client,
      });

      const list = members
        .sort((a, c) => a.id - c.id)
        .map((m) => toGroupMember(b, m))
        .filter((m): m is GroupMember => m !== null);
      return { group: resolveGroupView(b, group, now, store), members: list };
    },
  },
  {
    // "Add on WhatsApp" (BR-GRP-13, D-103): staff queue the direct add for chosen To-add members.
    ep: 'EP-GRP-10',
    method: 'POST',
    path: '/api/groups/:id/wa-add',
    branchScoped: true,
    request: epGrp10RequestSchema,
    response: epGrp10ResponseSchema,
    run({ params, body, branch, store, user, now, client }) {
      const b = branch!;
      const group = findGroupOrThrow(b, parsePositiveId(params.id));
      const req = body as EpGrp10Request;
      // Settle what is due first, so a member whose add just ended is not reported as still queued.
      resolveGroupView(b, group, now, store);
      if (!isGroupUsable(group.wa_status) || group.invite_link === null) throw ruleError('GROUP_NOT_READY');
      const sender = branchSender(b, store);
      if (!sender) throw ruleError('WA_NO_SENDER');
      if (sender.adds_per_day === 0) throw ruleError('WRONG_STATUS');

      const members = b.groupMembers.filter((m) => m.group_id === group.id).sort((a, c) => a.id - c.id);
      const wanted = new Set(req.student_ids);
      for (const id of wanted) {
        if (!members.some((m) => m.student_id === id)) {
          throw new MockHttpError({
            status: errorStatus('VALIDATION'),
            code: 'VALIDATION',
            message: errorMessage('VALIDATION'),
            fields: { student_ids: 'Choose students who are in this group.' },
          });
        }
      }

      let queued = 0;
      const skipped: EpGrp10Response['skipped'] = [];
      for (const member of members) {
        if (!wanted.has(member.student_id)) continue;
        const student = b.students.find((s) => s.id === member.student_id);
        if (!student) continue;
        const skip = (reason: EpGrp10Response['skipped'][number]['reason']) =>
          skipped.push({ student: toStudentRef(student), reason });
        if (member.wa_added_at !== null) skip('in_group');
        else if (member.add_queued_at !== null) skip('already_queued');
        else if (student.status === 'archived') skip('archived');
        else if (student.wa_invalid) skip('invalid_number');
        else if (student.wa_blocked) skip('blocked');
        else if (sender.added_today >= sender.adds_per_day) skip('limit_reached');
        else {
          // BR-WA-52: the count is raised when the add is queued.
          sender.added_today += 1;
          member.add_queued_at = now.toISOString();
          member.add_error = null;
          queued += 1;
        }
      }

      appendBranchActivity(b, {
        actor: user,
        action: 'group.members_add_queued',
        entity: 'groups',
        entity_id: group.id,
        summary: `Queued ${queued} member(s) to be added to ${group.name} on WhatsApp`,
        after: { count: queued, skipped: skipped.length },
        client,
      });

      const list = members
        .map((m) => toGroupMember(b, m))
        .filter((m): m is GroupMember => m !== null);
      return { group: resolveGroupView(b, group, now, store), members: list, queued, skipped };
    },
  },
  {
    // "Check who joined" (BR-GRP-14, BR-WA-55, D-113). The mock settles it at once: a member who was sent
    // the link and is not marked added is found in the group; a member nothing was done for stays To add.
    ep: 'EP-GRP-11',
    method: 'POST',
    path: '/api/groups/:id/check-members',
    branchScoped: true,
    response: epGrp11ResponseSchema,
    run({ params, branch, store, user, now, client }) {
      const b = branch!;
      const group = findGroupOrThrow(b, parsePositiveId(params.id));
      resolveGroupView(b, group, now, store);
      if (!isGroupUsable(group.wa_status) || group.invite_link === null) throw ruleError('GROUP_NOT_READY');
      if (!branchSender(b, store)) throw ruleError('WA_NO_SENDER');

      let found = 0;
      let missing = 0;
      for (const member of b.groupMembers.filter((m) => m.group_id === group.id)) {
        if (member.wa_added_at === null && member.invite_sent_at !== null) {
          member.wa_added_at = now.toISOString();
          member.add_error = null;
          found += 1;
        } else if (member.wa_added_at === null) {
          missing += 1;
        }
      }
      group.members_checked_at = now.toISOString();
      group.wa_error = null;

      appendBranchActivity(b, {
        actor: user,
        action: 'group.members_checked',
        entity: 'groups',
        entity_id: group.id,
        summary: `Checked who joined ${group.name}: ${found} newly found, ${missing} still to add`,
        after: { found, missing },
        client,
      });
      return { group: resolveGroupView(b, group, now, store), queued: true };
    },
  },
  {
    // "Place waiting students" (BR-GRP-15, D-129): the current students in no group whose gender is the
    // group's, oldest enrolment first, at most 200 a call. A dry run only lists them.
    ep: 'EP-GRP-12',
    method: 'POST',
    path: '/api/groups/:id/place-waiting',
    branchScoped: true,
    request: epGrp12RequestSchema,
    response: epGrp12ResponseSchema,
    run({ params, body, branch, store, user, now, client }) {
      const b = branch!;
      const group = findGroupOrThrow(b, parsePositiveId(params.id));
      const req = body as EpGrp12Request;
      if (group.archived) throw ruleError('WRONG_STATUS');

      const memberIds = new Set(b.groupMembers.map((m) => m.student_id));
      const waiting = b.students
        .filter(
          (s) =>
            s.status === 'active' &&
            !memberIds.has(s.id) &&
            s.gender === group.gender &&
            !hydrateStudent(b, s).past,
        )
        .sort((a, c) => a.enrol_date.localeCompare(c.enrol_date) || a.id - c.id);
      const batch = waiting.slice(0, CALL_CAP);
      if (req.dry_run) return { count: waiting.length, students: batch.map(toStudentRef) };

      const actorName = user?.name ?? 'Staff';
      const steps: Record<GroupStep, number> = {
        adding: 0,
        link_sent: 0,
        waiting_for_group: 0,
        limit_reached: 0,
        needs_staff: 0,
        in_group: 0,
      };
      for (const student of batch) {
        steps[addGroupMember(b, store, group.id, student.id, 'manual', now, actorName).step] += 1;
      }
      const remaining = waiting.length - batch.length;
      appendBranchActivity(b, {
        actor: user,
        action: 'group.place_waiting',
        entity: 'groups',
        entity_id: group.id,
        summary: `Placed ${batch.length} waiting student(s) in ${group.name}`,
        after: { placed: batch.length, remaining, steps },
        client,
      });
      return { placed: batch.length, steps, remaining };
    },
  },
  {
    // "Bring in {n} not joined" (BR-GRP-16, D-129): every member who is not in the group and has no add
    // queued, oldest first, each by the first rule that fits: staff (skipped), a direct add, or the link.
    ep: 'EP-GRP-13',
    method: 'POST',
    path: '/api/groups/:id/bring-in',
    branchScoped: true,
    request: epGrp13RequestSchema,
    response: epGrp13ResponseSchema,
    run({ params, body, branch, store, user, now, client }) {
      const b = branch!;
      const group = findGroupOrThrow(b, parsePositiveId(params.id));
      const req = body as EpGrp13Request;
      if (group.archived) throw ruleError('WRONG_STATUS');
      // Settle what is due first, so a member whose add just ended is not taken again.
      resolveGroupView(b, group, now, store);
      if (!isGroupUsable(group.wa_status) || group.invite_link === null) throw ruleError('GROUP_NOT_READY');
      const sender = branchSender(b, store);
      if (!sender) throw ruleError('WA_NO_SENDER');

      const members = b.groupMembers
        .filter((m) => m.group_id === group.id && hasNotJoined(m))
        .sort((a, c) => a.added_at.localeCompare(c.added_at) || a.id - c.id);
      const adds: StudentRef[] = [];
      const links: StudentRef[] = [];
      const skipped: BringInSkip[] = [];
      let addsLeft = Math.max(0, sender.adds_per_day - sender.added_today);
      let looked = 0;
      for (const member of members) {
        if (adds.length + links.length >= CALL_CAP) break;
        looked += 1;
        const student = findStudentRaw(b, member.student_id);
        if (!student) continue;
        const ref = toStudentRef(student);
        if (student.status === 'archived' || student.wa_invalid || student.wa_blocked) {
          skipped.push({ student: ref, reason: 'needs_staff' });
        } else if (addsLeft > 0 && member.add_error === null) {
          // BR-WA-52: the count is raised when the add is queued.
          addsLeft -= 1;
          adds.push(ref);
          if (!req.dry_run) {
            sender.added_today += 1;
            member.add_queued_at = now.toISOString();
          }
        } else if (member.invite_sent_at !== null && todayIST(new Date(member.invite_sent_at)) === todayIST(now)) {
          // BR-GRP-06: a student gets at most one link on a business date.
          skipped.push({ student: ref, reason: 'already_today' });
        } else {
          links.push(ref);
          if (!req.dry_run) queueGroupInvites(b, store, group, [member], user?.name ?? null, false);
        }
      }
      const remaining = members.length - looked;

      if (req.dry_run) {
        return { adds, links, skipped, remaining, estimate: mockEstimate(adds.length + links.length, now) };
      }
      appendBranchActivity(b, {
        actor: user,
        action: 'group.bring_in',
        entity: 'groups',
        entity_id: group.id,
        summary: `Brought in members of ${group.name}: ${adds.length} to add, ${links.length} sent the link, ${skipped.length} skipped`,
        after: { adds: adds.length, links: links.length, skipped: skipped.length, remaining },
        client,
      });
      return { adds_queued: adds.length, links_queued: links.length, skipped, remaining };
    },
  },
];
