import {
  epSaf01QuerySchema,
  epSaf01ResponseSchema,
  epSaf02RequestSchema,
  epSaf02ResponseSchema,
  epSaf03ResponseSchema,
  epSaf04RequestSchema,
  epSaf04ResponseSchema,
  epSaf05RequestSchema,
  epSaf05ResponseSchema,
  epSaf06RequestSchema,
  epSaf06ResponseSchema,
  epSaf08RequestSchema,
  epSaf08ResponseSchema,
  epSaf09RequestSchema,
  epSaf09ResponseSchema,
  epSaf10QuerySchema,
  epSaf10ResponseSchema,
  errorMessage,
  errorStatus,
  todayIST,
  type EpSaf01Query,
  type EpSaf02Request,
  type EpSaf04Request,
  type EpSaf05Request,
  type EpSaf06Request,
  type EpSaf08Request,
  type EpSaf09Request,
  type EpSaf10Query,
  type Queued,
  type SafetyLeftOut,
  type SkipReason,
  type StudentRef,
} from '@pulikkal/shared';
import {
  deriveStudentSafety,
  enqueueMockOutbox,
  findStudentRaw,
  hydrateStudent,
  isBranchSenderPaused,
  mockEstimate,
  resolveSafetyClassView,
  toStudentRef,
} from '../derive';
import type { StoredSafetyClass } from '../seed';
import { appendBranchActivity, type BranchStore, type MockStore } from '../store';
import { MockHttpError, type RouteEntry } from './types';

function parsePositiveId(raw: string): number {
  if (!/^[1-9]\d*$/.test(raw)) {
    throw new MockHttpError({
      status: errorStatus('VALIDATION'),
      code: 'VALIDATION',
      message: errorMessage('VALIDATION'),
      fields: { id: 'Invalid ID' },
    });
  }
  return Number(raw);
}

function findClassOrThrow(branch: BranchStore, id: number): StoredSafetyClass {
  const cls = branch.safetyClasses.find((c) => c.id === id);
  if (!cls) {
    throw new MockHttpError({
      status: errorStatus('NOT_FOUND'),
      code: 'NOT_FOUND',
      message: errorMessage('NOT_FOUND'),
    });
  }
  return cls;
}

function collectInvitees(
  branch: BranchStore,
  cls: StoredSafetyClass,
  args: { group_ids?: number[]; student_ids?: number[]; include_attended?: boolean },
): { invited: number; left_out: SafetyLeftOut[] } {
  const candidateIds = new Set<number>();
  if (args.group_ids) {
    const groupSet = new Set(args.group_ids);
    for (const m of branch.groupMembers) {
      if (groupSet.has(m.group_id)) candidateIds.add(m.student_id);
    }
  }
  if (args.student_ids) {
    for (const sid of args.student_ids) candidateIds.add(sid);
  }

  let invited = 0;
  const left_out: SafetyLeftOut[] = [];
  for (const sid of candidateIds) {
    const student = findStudentRaw(branch, sid);
    if (!student) continue;
    if (branch.attendance.some((a) => a.class_id === cls.id && a.student_id === sid)) {
      continue;
    }
    if (student.status === 'archived') {
      left_out.push({ student: toStudentRef(student), reason: 'archived' });
      continue;
    }
    if (!args.include_attended) {
      const safety = deriveStudentSafety(branch, sid);
      if (safety.state === 'attended') {
        left_out.push({ student: toStudentRef(student), reason: 'attended' });
        continue;
      }
    }
    branch.attendance.push({
      class_id: cls.id,
      student_id: sid,
      status: 'invited',
      marked_at: null,
      marked_by_name: null,
    });
    invited += 1;
  }

  return { invited, left_out };
}

function buildAttendanceView(branch: BranchStore, classId: number) {
  return branch.attendance
    .filter((a) => a.class_id === classId)
    .map((a) => {
      const student = findStudentRaw(branch, a.student_id);
      if (!student) return null;
      return {
        student: toStudentRef(student),
        status: a.status,
        marked_at: a.marked_at,
        marked_by_name: a.marked_by_name,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => a.student.name.localeCompare(b.student.name));
}

function notifyClassInvitees(
  branch: BranchStore,
  store: MockStore,
  cls: StoredSafetyClass,
  kind: 'safety_class_changed' | 'safety_class_cancelled',
  actorName: string | null,
): Queued {
  const now = store.clock();
  const rows = branch.attendance.filter((a) => a.class_id === cls.id);
  const skipped: { student: StudentRef; reason: SkipReason }[] = [];
  let queued = 0;

  for (const row of rows) {
    const student = findStudentRaw(branch, row.student_id);
    if (!student) continue;
    if (student.status === 'archived') {
      skipped.push({ student: toStudentRef(student), reason: 'archived' });
      continue;
    }
    if (student.wa_invalid) {
      skipped.push({ student: toStudentRef(student), reason: 'invalid_number' });
      continue;
    }
    if (student.wa_blocked) {
      skipped.push({ student: toStudentRef(student), reason: 'blocked' });
      continue;
    }
    queued += 1;
    enqueueMockOutbox(branch, store, {
      kind,
      student,
      values: {
        class_name: cls.name,
        class_date: cls.class_date,
        class_time: cls.start_time,
        class_place: cls.place ?? '',
      },
      actorName,
      related_type: 'safety_class',
      related_id: cls.id,
    });
  }

  return {
    queued,
    skipped,
    estimate: mockEstimate(queued, now, isBranchSenderPaused(branch, store)),
  };
}

export const safetyRoutes: RouteEntry[] = [
  {
    ep: 'EP-SAF-01',
    method: 'GET',
    path: '/api/safety-classes',
    branchScoped: true,
    query: epSaf01QuerySchema,
    response: epSaf01ResponseSchema,
    run({ query, branch, now }) {
      const q = query as EpSaf01Query;
      const limit = q.limit ? Number(q.limit) : 50;
      const offset = q.cursor && /^\d+$/.test(q.cursor) ? Number(q.cursor) : 0;
      const today = todayIST(now);

      const filtered = branch!.safetyClasses.filter((c) => {
        if (q.status && c.status !== q.status) return false;
        if (q.from && c.class_date < q.from) return false;
        if (q.to && c.class_date > q.to) return false;
        return true;
      });

      const upcoming = filtered
        .filter((c) => c.status === 'scheduled' && c.class_date >= today)
        .sort((a, b) => a.class_date.localeCompare(b.class_date) || a.start_time.localeCompare(b.start_time));
      const past = filtered
        .filter((c) => !(c.status === 'scheduled' && c.class_date >= today))
        .sort((a, b) => b.class_date.localeCompare(a.class_date) || b.id - a.id);
      const ordered = [...upcoming, ...past];

      const items = ordered
        .slice(offset, offset + limit)
        .map((c) => resolveSafetyClassView(branch!, c));
      const next_cursor = offset + limit < ordered.length ? String(offset + limit) : null;
      return { items, next_cursor };
    },
  },
  {
    ep: 'EP-SAF-10',
    method: 'GET',
    path: '/api/safety-classes/candidates',
    branchScoped: true,
    query: epSaf10QuerySchema,
    response: epSaf10ResponseSchema,
    run({ query, branch }) {
      const q = query as EpSaf10Query;
      const groupFilter = q.group_ids
        ? new Set(q.group_ids.split(',').map((id) => Number(id)))
        : null;
      const needle = q.q?.trim().toLowerCase() ?? '';

      const items = branch!.students
        .filter((s) => s.status === 'active')
        .map((raw) => hydrateStudent(branch!, raw))
        .filter((s) => {
          if (groupFilter && (!s.group || !groupFilter.has(s.group.id))) return false;
          if (needle) {
            const digits = needle.replace(/\D/g, '');
            const matches =
              s.name.toLowerCase().includes(needle) ||
              s.code.toLowerCase().includes(needle) ||
              (digits.length >= 2 && s.whatsapp.includes(digits));
            if (!matches) return false;
          }
          return true;
        })
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((s) => ({
          ...toStudentRef(s),
          // EP-SAF-10 keeps a plain reference: the chip is for the student and group screens (D-129).
          group: s.group ? { id: s.group.id, name: s.group.name } : null,
          attended_on: s.safety.state === 'attended' ? s.safety.date : null,
        }));

      return { items };
    },
  },
  {
    ep: 'EP-SAF-02',
    method: 'POST',
    path: '/api/safety-classes',
    branchScoped: true,
    request: epSaf02RequestSchema,
    response: epSaf02ResponseSchema,
    run({ body, branch, user, store, now, client }) {
      const b = branch!;
      const req = body as EpSaf02Request;
      const cls: StoredSafetyClass = {
        id: b.nextSafetyClassId++,
        name: req.name?.trim() || b.settings.safety_class.default_name,
        class_date: req.class_date,
        start_time: req.start_time,
        place: req.place?.trim() ? req.place.trim() : b.settings.safety_class.default_place || null,
        note: req.note?.trim() ? req.note.trim() : null,
        reminders: req.reminders
          ? req.reminders.map((r) => ({ ...r }))
          : b.settings.safety_class.reminders.map((r) => ({ ...r })),
        status: 'scheduled',
        copied_from_id: null,
      };
      b.safetyClasses.push(cls);

      const { invited, left_out } = collectInvitees(b, cls, {
        group_ids: req.group_ids,
        student_ids: req.student_ids,
        include_attended: req.include_attended,
      });

      appendBranchActivity(b, {
        actor: user,
        action: 'safety.create',
        entity: 'safety_classes',
        entity_id: cls.id,
        summary: `Scheduled ${cls.name} on ${cls.class_date} (${invited} invited)`,
        after: { class_date: cls.class_date, start_time: cls.start_time, invited },
        client,
      });

      return {
        safety_class: resolveSafetyClassView(b, cls),
        invited,
        left_out,
        estimate: mockEstimate(invited, now, isBranchSenderPaused(b, store)),
      };
    },
  },
  {
    ep: 'EP-SAF-03',
    method: 'GET',
    path: '/api/safety-classes/:id',
    branchScoped: true,
    response: epSaf03ResponseSchema,
    run({ params, branch }) {
      const b = branch!;
      const cls = findClassOrThrow(b, parsePositiveId(params.id));
      const attendance = buildAttendanceView(b, cls.id);
      const relatedOutbox = b.outbox.filter(
        (r) =>
          r.related_type === 'safety_class' &&
          r.related_id === cls.id &&
          r.template_kind === 'safety_class_reminder',
      );
      const expired = relatedOutbox.filter((r) => r.status === 'expired').length;
      const failed = relatedOutbox.filter((r) => r.status === 'failed').length;
      const sent = relatedOutbox.filter((r) => r.status === 'sent' || r.status === 'sent_manual').length;
      const queued = relatedOutbox.filter((r) => r.status === 'pending' || r.status === 'leased').length;

      const reminders_sent = cls.reminders.map((_, index) => ({
        index,
        queued: index === 0 ? queued : 0,
        sent: index === 0 ? sent : 0,
        failed: index === 0 ? failed : 0,
        expired: index === 0 ? expired : 0,
      }));

      return {
        safety_class: resolveSafetyClassView(b, cls),
        attendance,
        reminders_sent,
      };
    },
  },
  {
    ep: 'EP-SAF-04',
    method: 'PATCH',
    path: '/api/safety-classes/:id',
    branchScoped: true,
    request: epSaf04RequestSchema,
    response: epSaf04ResponseSchema,
    run({ params, body, branch, user, store, client }) {
      const b = branch!;
      const cls = findClassOrThrow(b, parsePositiveId(params.id));
      const req = body as EpSaf04Request;
      if (req.name !== undefined) cls.name = req.name;
      if (req.class_date !== undefined) cls.class_date = req.class_date;
      if (req.start_time !== undefined) cls.start_time = req.start_time;
      if (req.place !== undefined) cls.place = req.place.trim() || null;
      if (req.note !== undefined) cls.note = req.note.trim() || null;
      if (req.reminders !== undefined) cls.reminders = req.reminders.map((r) => ({ ...r }));

      const notified = req.notify
        ? notifyClassInvitees(b, store, cls, 'safety_class_changed', user?.name ?? null)
        : null;

      appendBranchActivity(b, {
        actor: user,
        action: 'safety.update',
        entity: 'safety_classes',
        entity_id: cls.id,
        summary: `Updated ${cls.name} (${cls.class_date})`,
        after: { notify: Boolean(req.notify) },
        client,
      });

      return {
        safety_class: resolveSafetyClassView(b, cls),
        notified,
      };
    },
  },
  {
    ep: 'EP-SAF-05',
    method: 'POST',
    path: '/api/safety-classes/:id/cancel',
    branchScoped: true,
    request: epSaf05RequestSchema,
    response: epSaf05ResponseSchema,
    run({ params, body, branch, user, store, client }) {
      const b = branch!;
      const cls = findClassOrThrow(b, parsePositiveId(params.id));
      const req = body as EpSaf05Request;
      cls.status = 'cancelled';

      const notified = req.notify
        ? notifyClassInvitees(b, store, cls, 'safety_class_cancelled', user?.name ?? null)
        : null;

      appendBranchActivity(b, {
        actor: user,
        action: 'safety.cancel',
        entity: 'safety_classes',
        entity_id: cls.id,
        summary: `Cancelled ${cls.name} (${cls.class_date})`,
        after: { notify: req.notify },
        client,
      });

      return {
        safety_class: resolveSafetyClassView(b, cls),
        notified,
      };
    },
  },
  {
    ep: 'EP-SAF-06',
    method: 'POST',
    path: '/api/safety-classes/:id/invitees',
    branchScoped: true,
    request: epSaf06RequestSchema,
    response: epSaf06ResponseSchema,
    run({ params, body, branch, user, client }) {
      const b = branch!;
      const cls = findClassOrThrow(b, parsePositiveId(params.id));
      const req = body as EpSaf06Request;
      const result = collectInvitees(b, cls, req);

      appendBranchActivity(b, {
        actor: user,
        action: 'safety.invitees_add',
        entity: 'safety_classes',
        entity_id: cls.id,
        summary: `Added ${result.invited} invitee(s) to ${cls.name}`,
        after: { invited: result.invited, left_out: result.left_out.length },
        client,
      });

      return result;
    },
  },
  {
    ep: 'EP-SAF-07',
    method: 'DELETE',
    path: '/api/safety-classes/:id/invitees/:studentId',
    branchScoped: true,
    status: 204,
    run({ params, branch, user, client }) {
      const b = branch!;
      const cls = findClassOrThrow(b, parsePositiveId(params.id));
      const studentId = parsePositiveId(params.studentId);
      const before = b.attendance.length;
      b.attendance = b.attendance.filter(
        (a) => !(a.class_id === cls.id && a.student_id === studentId),
      );
      if (b.attendance.length === before) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }
      appendBranchActivity(b, {
        actor: user,
        action: 'safety.invitee_remove',
        entity: 'safety_classes',
        entity_id: cls.id,
        summary: `Removed student ${studentId} from ${cls.name}`,
        client,
      });
      return undefined;
    },
  },
  {
    ep: 'EP-SAF-08',
    method: 'PUT',
    path: '/api/safety-classes/:id/attendance',
    branchScoped: true,
    request: epSaf08RequestSchema,
    response: epSaf08ResponseSchema,
    run({ params, body, branch, user, now, client }) {
      const b = branch!;
      const cls = findClassOrThrow(b, parsePositiveId(params.id));
      const req = body as EpSaf08Request;
      const nowIso = now.toISOString();
      const actorName = user?.name ?? 'Staff';

      for (const mark of req.marks) {
        const row = b.attendance.find(
          (a) => a.class_id === cls.id && a.student_id === mark.student_id,
        );
        if (!row) continue;
        row.status = mark.status;
        if (mark.status === 'invited') {
          row.marked_at = null;
          row.marked_by_name = null;
        } else {
          row.marked_at = nowIso;
          row.marked_by_name = actorName;
        }
      }

      const classRows = b.attendance.filter((a) => a.class_id === cls.id);
      if (classRows.length > 0 && classRows.every((r) => r.status !== 'invited')) {
        cls.status = 'done';
      }

      appendBranchActivity(b, {
        actor: user,
        action: 'safety.attendance',
        entity: 'safety_classes',
        entity_id: cls.id,
        summary: `Saved ${req.marks.length} attendance mark(s) for ${cls.name}`,
        after: { marks: req.marks.length },
        client,
      });

      return {
        safety_class: resolveSafetyClassView(b, cls),
        attendance: buildAttendanceView(b, cls.id),
      };
    },
  },
  {
    ep: 'EP-SAF-09',
    method: 'POST',
    path: '/api/safety-classes/:id/copy',
    branchScoped: true,
    request: epSaf09RequestSchema,
    response: epSaf09ResponseSchema,
    run({ params, body, branch, user, client }) {
      const b = branch!;
      const source = findClassOrThrow(b, parsePositiveId(params.id));
      const req = body as EpSaf09Request;

      const next: StoredSafetyClass = {
        id: b.nextSafetyClassId++,
        name: source.name,
        class_date: req.class_date,
        start_time: req.start_time,
        place: source.place,
        note: source.note,
        reminders: b.settings.safety_class.reminders.map((r) => ({ ...r })),
        status: 'scheduled',
        copied_from_id: source.id,
      };
      b.safetyClasses.push(next);

      const carryOver = b.attendance.filter(
        (a) => a.class_id === source.id && a.status !== 'present',
      );
      let invited = 0;
      for (const row of carryOver) {
        const student = findStudentRaw(b, row.student_id);
        if (!student || student.status === 'archived') continue;
        b.attendance.push({
          class_id: next.id,
          student_id: row.student_id,
          status: 'invited',
          marked_at: null,
          marked_by_name: null,
        });
        invited += 1;
      }

      appendBranchActivity(b, {
        actor: user,
        action: 'safety.copy',
        entity: 'safety_classes',
        entity_id: next.id,
        summary: `Created next ${next.name} on ${next.class_date} with ${invited} student(s)`,
        after: { copied_from_id: source.id, invited },
        client,
      });

      return {
        safety_class: resolveSafetyClassView(b, next),
        invited,
      };
    },
  },
];
