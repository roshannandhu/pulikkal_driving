import type { Role } from '@pulikkal/shared/types';
import { istDayHourMin } from '../../wa/limits';
import { getSystemKvMap } from './kv';
import {
  findActiveBranchStaffIds,
  findActiveInstructorUsersByStaffIds,
  findActiveSuperAdminIds,
} from './receivers';
import type { QueuedUserPush } from './send';
import { PUSH_TEXT, whileAwayTextSpec, type PushItemKey } from './text';

interface BranchAuditRow {
  id: number;
  at: string;
  actor_id: number | null;
  action: string;
  entity_id: number | null;
  student_id: number | null;
  after_json: string | null;
}

interface CentralAuditRow {
  id: number;
  at: string;
  actor_id: number | null;
  action: string;
  entity: string;
  entity_id: number | null;
  after_json: string | null;
}

export function isPushQuietHours(at: Date): boolean {
  const { minOfDay } = istDayHourMin(at);
  return minOfDay >= 21 * 60 || minOfDay < 7 * 60;
}

function parseJsonObject(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

interface EventAccumulator {
  quietByUser: Map<number, { role: Role; count: number }>;
  dayByUser: Map<number, Map<PushItemKey, number>>;
}

function addTargetEvent(
  acc: EventAccumulator,
  receiverIds: number[],
  role: Role,
  item: PushItemKey,
  inQuietHours: boolean,
  excludeUserIds: Array<number | null>,
): void {
  const excluded = new Set(excludeUserIds.filter((id): id is number => id !== null));
  for (const userId of receiverIds) {
    if (excluded.has(userId)) continue;
    if (inQuietHours) {
      const prev = acc.quietByUser.get(userId);
      acc.quietByUser.set(userId, { role, count: (prev?.count ?? 0) + 1 });
    } else {
      let itemMap = acc.dayByUser.get(userId);
      if (!itemMap) {
        itemMap = new Map<PushItemKey, number>();
        acc.dayByUser.set(userId, itemMap);
      }
      itemMap.set(item, (itemMap.get(item) ?? 0) + 1);
    }
  }
}

function flushAccumulator(
  acc: EventAccumulator,
  branchSlug?: string,
): QueuedUserPush[] {
  const pushes: QueuedUserPush[] = [];
  for (const [userId, info] of acc.quietByUser.entries()) {
    pushes.push({
      userId,
      spec: whileAwayTextSpec(info.role),
      count: info.count,
      ...(branchSlug !== undefined ? { branchSlug } : {}),
    });
  }
  for (const [userId, itemsMap] of acc.dayByUser.entries()) {
    for (const [itemKey, count] of itemsMap.entries()) {
      pushes.push({
        userId,
        spec: PUSH_TEXT[itemKey],
        count,
        ...(branchSlug !== undefined ? { branchSlug } : {}),
      });
    }
  }
  return pushes;
}

const STUDENT_EVENT_ACTIONS = new Set([
  'student.create',
  'student.update',
  'student.stage',
  'student.category_change',
  'student.fee_change',
  'student.classes_total_change',
]);

// D-136: no "New student", "Extra classes added" or "Payment recorded" for an instructor (no student is
// "mine"); a student added by an instructor goes to staff and every Super Admin, a rejection to its instructor.
const BRANCH_EVENT_ACTIONS = [
  ...STUDENT_EVENT_ACTIONS,
  'payment.collect_request',
  'payment.collect',
  'payment.collect_reject',
  'student.request',
  'student.reject',
  'refund.create',
  'payment.void',
  'student.delete',
];

export async function collectBranchEventPushes(options: {
  centralD1: D1Database;
  branchD1: D1Database;
  branchId: number;
  branchSlug: string;
  at: string;
}): Promise<{ pushes: QueuedUserPush[]; nextCursorKv?: { key: string; value: string } }> {
  const { centralD1, branchD1, branchId, branchSlug } = options;
  const cursorKey = `push.cursor.${branchSlug}`;
  const kv = await getSystemKvMap(centralD1, [cursorKey]);
  const cursorRaw = kv.get(cursorKey);

  if (cursorRaw === undefined) {
    const maxRow = await branchD1
      .prepare('SELECT COALESCE(MAX(id), 0) AS max_id FROM audit_log')
      .first<{ max_id: number }>();
    return {
      pushes: [],
      nextCursorKv: { key: cursorKey, value: String(Number(maxRow?.max_id ?? 0)) },
    };
  }

  const cursorId = Number(cursorRaw) || 0;
  const rowsRes = await branchD1
    .prepare(
      `SELECT id, at, actor_id, action, entity_id, student_id, after_json
         FROM audit_log
        WHERE id > ?1
        ORDER BY id ASC`,
    )
    .bind(cursorId)
    .all<BranchAuditRow>();
  const rows = rowsRes.results ?? [];
  if (rows.length === 0) {
    return { pushes: [] };
  }

  const highestId = rows[rows.length - 1]!.id;
  const relevantRows = rows.filter((r) => BRANCH_EVENT_ACTIONS.includes(r.action));
  if (relevantRows.length === 0) {
    return { pushes: [], nextCursorKv: { key: cursorKey, value: String(highestId) } };
  }

  // BR-PSH-05: a rejected student's answer goes to the instructor of its pending_students row.
  const rejectedPendingIds = relevantRows
    .filter((r) => r.action === 'student.reject' && r.entity_id !== null)
    .map((r) => r.entity_id as number);
  const pendingInstructor = new Map<number, number>();
  if (rejectedPendingIds.length > 0) {
    const res = await branchD1
      .prepare('SELECT id, instructor_staff_id FROM pending_students WHERE id IN (SELECT value FROM json_each(?1))')
      .bind(JSON.stringify(rejectedPendingIds))
      .all<{ id: number; instructor_staff_id: number }>();
    for (const p of res.results ?? []) pendingInstructor.set(p.id, p.instructor_staff_id);
  }

  // The instructors who made a request (D-133 collections, D-136 students) get its answer.
  const requesterStaffIds = new Set<number>();
  for (const r of relevantRows) {
    const after = parseJsonObject(r.after_json);
    const requester =
      r.action === 'payment.collect' || r.action === 'payment.collect_reject'
        ? after?.collected_by_staff_id
        : r.action === 'student.reject' && r.entity_id !== null
          ? pendingInstructor.get(r.entity_id)
          : null;
    if (typeof requester === 'number' && requester > 0) {
      requesterStaffIds.add(requester);
    }
  }

  const [staffIds, superAdminIds, instructorUsersByStaffId] = await Promise.all([
    findActiveBranchStaffIds(centralD1, branchId),
    findActiveSuperAdminIds(centralD1),
    findActiveInstructorUsersByStaffIds(centralD1, branchId, Array.from(requesterStaffIds)),
  ]);

  const acc: EventAccumulator = { quietByUser: new Map(), dayByUser: new Map() };

  for (const row of relevantRows) {
    const rowDate = new Date(row.at);
    const inQuiet = Number.isNaN(rowDate.getTime()) ? false : isPushQuietHours(rowDate);
    const after = parseJsonObject(row.after_json);

    if (STUDENT_EVENT_ACTIONS.has(row.action)) {
      const stage = after?.stage;
      const stageItem: PushItemKey | null =
        stage === 'test_failed'
          ? 'test_failed'
          : stage === 'test_passed'
            ? 'test_passed'
            : stage === 'licence_issued'
              ? 'licence_issued'
              : null;
      if (stageItem) {
        addTargetEvent(acc, staffIds, 'staff', stageItem, inQuiet, [row.actor_id]);
      }
      continue;
    }

    // D-136: a student added by an instructor waits for staff and every Super Admin; a rejection goes to the
    // instructor who added the student, with no name and no reason (BR-PSH-03). An approval sends nothing.
    if (row.action === 'student.request') {
      addTargetEvent(acc, staffIds, 'staff', 'student_to_approve', inQuiet, [row.actor_id]);
      addTargetEvent(acc, superAdminIds, 'super_admin', 'student_to_approve', inQuiet, [row.actor_id]);
      continue;
    }

    if (row.action === 'student.reject') {
      const requester = row.entity_id !== null ? (pendingInstructor.get(row.entity_id) ?? null) : null;
      if (requester !== null) {
        const receivers = instructorUsersByStaffId.get(requester) ?? [];
        addTargetEvent(acc, receivers, 'instructor', 'student_rejected', inQuiet, [row.actor_id]);
      }
      continue;
    }

    // D-133: a request goes to the branch's staff and every Super Admin; its answer goes to the instructor
    // who asked. No push holds a name, an amount or the reason of a rejection (BR-PSH-03).
    if (row.action === 'payment.collect_request') {
      addTargetEvent(acc, staffIds, 'staff', 'collection_to_approve', inQuiet, [row.actor_id]);
      addTargetEvent(acc, superAdminIds, 'super_admin', 'collection_to_approve', inQuiet, [
        row.actor_id,
      ]);
      continue;
    }

    if (row.action === 'payment.collect' || row.action === 'payment.collect_reject') {
      const requester =
        typeof after?.collected_by_staff_id === 'number' ? after.collected_by_staff_id : null;
      if (requester !== null) {
        const receivers = instructorUsersByStaffId.get(requester) ?? [];
        addTargetEvent(
          acc,
          receivers,
          'instructor',
          row.action === 'payment.collect' ? 'collection_approved' : 'collection_rejected',
          inQuiet,
          [row.actor_id],
        );
      }
      continue;
    }

    if (row.action === 'refund.create') {
      addTargetEvent(acc, superAdminIds, 'super_admin', 'refund_recorded', inQuiet, [
        row.actor_id,
      ]);
      continue;
    }

    if (row.action === 'payment.void') {
      addTargetEvent(acc, superAdminIds, 'super_admin', 'payment_cancelled', inQuiet, [
        row.actor_id,
      ]);
      continue;
    }

    if (row.action === 'student.delete') {
      addTargetEvent(acc, superAdminIds, 'super_admin', 'student_deleted', inQuiet, [
        row.actor_id,
      ]);
    }
  }

  return {
    pushes: flushAccumulator(acc, branchSlug),
    nextCursorKv: { key: cursorKey, value: String(highestId) },
  };
}

export async function collectCentralEventPushes(options: {
  centralD1: D1Database;
  at: string;
}): Promise<{ pushes: QueuedUserPush[]; nextCursorKv?: { key: string; value: string } }> {
  const { centralD1 } = options;
  const cursorKey = 'push.cursor.central';
  const kv = await getSystemKvMap(centralD1, [cursorKey]);
  const cursorRaw = kv.get(cursorKey);

  if (cursorRaw === undefined) {
    const maxRow = await centralD1
      .prepare('SELECT COALESCE(MAX(id), 0) AS max_id FROM admin_audit_log')
      .first<{ max_id: number }>();
    return {
      pushes: [],
      nextCursorKv: { key: cursorKey, value: String(Number(maxRow?.max_id ?? 0)) },
    };
  }

  const cursorId = Number(cursorRaw) || 0;
  const rowsRes = await centralD1
    .prepare(
      `SELECT id, at, actor_id, action, entity, entity_id, after_json
         FROM admin_audit_log
        WHERE id > ?1
        ORDER BY id ASC`,
    )
    .bind(cursorId)
    .all<CentralAuditRow>();
  const rows = rowsRes.results ?? [];
  if (rows.length === 0) {
    return { pushes: [] };
  }

  const highestId = rows[rows.length - 1]!.id;
  const superAdminIds = await findActiveSuperAdminIds(centralD1);
  const acc: EventAccumulator = { quietByUser: new Map(), dayByUser: new Map() };

  for (const row of rows) {
    const rowDate = new Date(row.at);
    const inQuiet = Number.isNaN(rowDate.getTime()) ? false : isPushQuietHours(rowDate);
    const targetUserId = row.entity === 'user' || row.entity === 'users' ? row.entity_id : null;

    if (row.action === 'auth.password_reset_requested') {
      addTargetEvent(acc, superAdminIds, 'super_admin', 'password_reset_asked', inQuiet, [
        row.actor_id,
        targetUserId,
      ]);
      continue;
    }

    if (row.action === 'auth.login_refused') {
      const after = parseJsonObject(row.after_json);
      if (after?.locked === true) {
        addTargetEvent(acc, superAdminIds, 'super_admin', 'account_locked', inQuiet, [
          row.actor_id,
          targetUserId,
        ]);
      }
    }
  }

  return {
    pushes: flushAccumulator(acc),
    nextCursorKv: { key: cursorKey, value: String(highestId) },
  };
}
