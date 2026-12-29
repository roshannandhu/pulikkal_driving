import { groupSchema } from '@pulikkal/shared/schemas/groups';
import type { Group, GroupStep } from '@pulikkal/shared/types';
import { now, nowISO, todayBusinessDate } from '../../lib/time';
import {
  CODE_TOKEN,
  GROUP_ID_TOKEN,
  prepareEnqueue,
  prepareEnqueueAddMemberJob,
  STUDENT_ID_TOKEN,
} from '../../wa/enqueue';
import { getAllSenderCounts, istDayHourMin } from '../../wa/limits';

export interface GroupRawRow {
  id: number;
  uid: string;
  name: string;
  gender: string;
  start_date: string;
  end_date: string;
  wa_status: string;
  wa_group_jid: string | null;
  invite_link: string | null;
  wa_error: string | null;
  members_checked_at: string | null;
  archived: number;
  created_at: string;
  created_by: number;
  created_by_name: string;
}

export interface SenderDirectAddConfig {
  id: number;
  status: string;
  adds_per_day: number;
}

export async function loadSenderDirectAddContext(
  centralD1: D1Database,
  waSenderId: number | null,
  currentNow: Date = now(),
): Promise<{ sender: SenderDirectAddConfig | null; addedToday: number }> {
  if (waSenderId === null) {
    return { sender: null, addedToday: 0 };
  }
  const [senderRow, countsMap] = await Promise.all([
    centralD1
      .prepare('SELECT id, status, adds_per_day FROM wa_senders WHERE id = ?1 LIMIT 1')
      .bind(waSenderId)
      .first<SenderDirectAddConfig>(),
    getAllSenderCounts(centralD1, currentNow),
  ]);
  if (!senderRow) {
    return { sender: null, addedToday: 0 };
  }
  const counts = countsMap.get(waSenderId);
  return {
    sender: senderRow,
    addedToday: counts?.added_today ?? 0,
  };
}

export async function incrementSenderAddsToday(
  centralD1: D1Database,
  waSenderId: number,
  incrementBy: number,
  currentNow: Date = now(),
): Promise<void> {
  if (incrementBy <= 0) return;
  const { day, hour } = istDayHourMin(currentNow);
  await centralD1
    .prepare(
      `INSERT INTO wa_send_counts (sender_id, day, hour, count, adds)
       VALUES (?1, ?2, ?3, 0, ?4)
       ON CONFLICT(sender_id, day, hour) DO UPDATE SET adds = wa_send_counts.adds + ?4`,
    )
    .bind(waSenderId, day, hour, incrementBy)
    .run();
}

export async function findActiveMatchingGroupForEnrolment(
  d1: D1Database,
  gender: string | null | undefined,
  enrolDate: string,
): Promise<GroupRawRow | null> {
  if (gender !== 'male' && gender !== 'female') {
    return null;
  }
  const row = await d1
    .prepare(
      `SELECT * FROM groups
        WHERE archived = 0
          AND gender = ?1
          AND start_date <= ?2
          AND end_date >= ?2
        ORDER BY start_date DESC, id ASC
        LIMIT 1`,
    )
    .bind(gender, enrolDate)
    .first<GroupRawRow>();
  return row ?? null;
}

export function isGroupUsableStatus(waStatus: string, inviteLink: string | null): boolean {
  return (waStatus === 'ready' || waStatus === 'manual') && Boolean(inviteLink);
}

export async function getGroupCountsMap(
  d1: D1Database,
  groupIds: number[],
): Promise<Map<number, { member_count: number; invited_count: number; added_count: number; waiting_count: number }>> {
  const out = new Map<
    number,
    { member_count: number; invited_count: number; added_count: number; waiting_count: number }
  >();
  if (groupIds.length === 0) return out;
  const rows = await d1
    .prepare(
      `SELECT
         group_id,
         COUNT(*) AS member_count,
         COALESCE(SUM(CASE WHEN invite_sent_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS invited_count,
         COALESCE(SUM(CASE WHEN wa_added_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS added_count,
         COALESCE(SUM(CASE WHEN wa_added_at IS NULL AND add_queued_at IS NULL AND invite_sent_at IS NULL THEN 1 ELSE 0 END), 0) AS waiting_count
       FROM group_members
       WHERE group_id IN (SELECT value FROM json_each(?1))
       GROUP BY group_id`,
    )
    .bind(JSON.stringify(groupIds))
    .all<{
      group_id: number;
      member_count: number;
      invited_count: number;
      added_count: number;
      waiting_count: number;
    }>();

  for (const r of rows.results) {
    out.set(r.group_id, {
      member_count: Number(r.member_count ?? 0),
      invited_count: Number(r.invited_count ?? 0),
      added_count: Number(r.added_count ?? 0),
      waiting_count: Number(r.waiting_count ?? 0),
    });
  }
  return out;
}

export function mapGroupRow(
  row: GroupRawRow,
  counts: { member_count: number; invited_count: number; added_count: number; waiting_count: number } | undefined,
  addsPerDay: number,
): Group {
  const usable = isGroupUsableStatus(row.wa_status, row.invite_link);
  return groupSchema.parse({
    id: row.id,
    name: row.name,
    gender: row.gender,
    start_date: row.start_date,
    end_date: row.end_date,
    wa_status: row.wa_status,
    invite_link: row.invite_link,
    wa_error: row.wa_error,
    members_checked_at: row.members_checked_at,
    archived: row.archived === 1,
    member_count: counts?.member_count ?? 0,
    invited_count: counts?.invited_count ?? 0,
    added_count: counts?.added_count ?? 0,
    waiting_count: counts?.waiting_count ?? 0,
    direct_add: usable && addsPerDay > 0,
  });
}

export function cancelPendingAddMemberForStudentStatement(
  d1: D1Database,
  studentId: number,
  reason = 'Member removed or moved',
): D1PreparedStatement {
  return d1
    .prepare(
      `UPDATE wa_outbox
          SET status = 'cancelled',
              last_error = ?1
        WHERE student_id = ?2
          AND job = 'add_member'
          AND status = 'pending'`,
    )
    .bind(reason, studentId);
}

export async function loadExistingAddOutboxStatusMap(
  d1: D1Database,
  groupId: number,
  studentIds: readonly number[],
  day: string,
): Promise<Map<string, string>> {
  if (studentIds.length === 0) return new Map();
  const keys = studentIds.map((sid) => `grpadd:${groupId}:${sid}:${day}`);
  const rows = await d1
    .prepare(
      `SELECT dedupe_key, status
         FROM wa_outbox
        WHERE dedupe_key IN (SELECT value FROM json_each(?1))`,
    )
    .bind(JSON.stringify(keys))
    .all<{ dedupe_key: string; status: string }>();
  return new Map(rows.results.map((r) => [r.dedupe_key, r.status]));
}

/** The invite messages of `day` that already hold their key (`invite:{group}:{student}:{day}`), whatever their status. */
export async function loadInviteKeysOfDay(
  d1: D1Database,
  groupId: number,
  studentIds: readonly number[],
  day: string,
): Promise<Set<string>> {
  if (studentIds.length === 0) return new Set();
  const keys = studentIds.map((sid) => `invite:${groupId}:${sid}:${day}`);
  const rows = await d1
    .prepare('SELECT dedupe_key FROM wa_outbox WHERE dedupe_key IN (SELECT value FROM json_each(?1))')
    .bind(JSON.stringify(keys))
    .all<{ dedupe_key: string }>();
  return new Set(rows.results.map((r) => r.dedupe_key));
}

/**
 * BR-GRP-13, BR-GRP-16, BR-WA-54: an `add_member` job of today that ended (failed, expired or cancelled) does not
 * block a new try that a person asked for ("Add on WhatsApp", "Bring in"). `existingStatus` is the status of the row
 * that holds the day's key (`grpadd:{group}:{student}:{day}`). Returns the statement that frees the key by renaming
 * the ended row, which stays as history, or null when no job has ended. Run it before the new job's INSERT.
 */
export function releaseEndedAddKeyStatement(
  d1: D1Database,
  existingStatus: string | undefined,
  addKey: string,
): D1PreparedStatement | null {
  if (existingStatus !== 'failed' && existingStatus !== 'expired' && existingStatus !== 'cancelled') {
    return null;
  }
  return d1
    .prepare(
      `UPDATE wa_outbox
          SET dedupe_key = dedupe_key || ':retry' || id
        WHERE dedupe_key = ?1 AND status IN ('failed', 'expired', 'cancelled')`,
    )
    .bind(addKey);
}

/**
 * Single implementation of BR-GRP-04 (D-103): brings one group member into their WhatsApp group.
 * Callers execute returned statements in their branch batch, and if `addQueuedIncrement > 0`
 * increment `wa_send_counts.adds` in central DB immediately afterwards (`BR-WA-52`).
 */
export async function prepareBringMemberIntoGroup(opts: {
  d1: D1Database;
  group: Pick<GroupRawRow, 'name' | 'wa_status' | 'wa_group_jid' | 'invite_link'> & {
    id: number | null;
    uid?: string | null;
  };
  member: {
    wa_added_at: string | null;
    add_queued_at: string | null;
    invite_sent_at: string | null;
  };
  student: {
    id: number | null;
    uid: string;
    code: string;
    name: string;
    whatsapp: string;
    status: string;
    wa_blocked: number;
    wa_invalid: number;
  };
  sender: SenderDirectAddConfig | null;
  addsState: { addedToday: number };
  branchName: string;
  branchPhone: string;
  groupInviteTemplate: { body: string; enabled: number } | null;
  actor: { id: number | null; name: string | null };
  existingAddStatusByKey?: Map<string, string>;
  today?: string;
  at?: string;
}): Promise<{
  step: GroupStep;
  statements: D1PreparedStatement[];
  addQueuedIncrement: number;
}> {
  if (opts.member.wa_added_at) {
    return { step: 'in_group', statements: [], addQueuedIncrement: 0 };
  }
  if (opts.member.add_queued_at) {
    return { step: 'adding', statements: [], addQueuedIncrement: 0 };
  }
  if (opts.member.invite_sent_at) {
    return { step: 'link_sent', statements: [], addQueuedIncrement: 0 };
  }

  if (!isGroupUsableStatus(opts.group.wa_status, opts.group.invite_link)) {
    return { step: 'waiting_for_group', statements: [], addQueuedIncrement: 0 };
  }

  if (
    opts.student.status === 'archived' ||
    opts.student.wa_blocked === 1 ||
    opts.student.wa_invalid === 1 ||
    !opts.sender
  ) {
    return { step: 'needs_staff', statements: [], addQueuedIncrement: 0 };
  }

  const today = opts.today ?? todayBusinessDate();
  const at = opts.at ?? nowISO();

  // Step 3: adds_per_day === 0 -> invite link is the path (D-100).
  const isNewBatchStudent = opts.student.id === null;
  const isNewGroup = opts.group.id === null;
  if (opts.sender.adds_per_day <= 0) {
    const groupSegment = isNewGroup ? GROUP_ID_TOKEN : String(opts.group.id);
    const studentSegment = isNewBatchStudent ? STUDENT_ID_TOKEN : String(opts.student.id);
    const dedupeKey = `invite:${groupSegment}:${studentSegment}:${today}`;
    const prepared = await prepareEnqueue({
      d1: opts.d1,
      waSenderId: opts.sender.id,
      kind: 'group_invite',
      student: {
        id: opts.student.id,
        uid: opts.student.uid,
        code: opts.student.code,
        name: opts.student.name,
        whatsapp: opts.student.whatsapp,
        wa_blocked: opts.student.wa_blocked,
        wa_invalid: opts.student.wa_invalid,
      },
      values: {
        branch_name: opts.branchName,
        branch_phone: opts.branchPhone,
        group_name: opts.group.name,
        group_link: opts.group.invite_link ?? '',
      },
      dedupeKey,
      actor: opts.actor,
      relatedType: 'group',
      relatedId: opts.group.id,
      relatedUid: opts.group.uid ?? null,
      at,
      templateOverride: opts.groupInviteTemplate,
    });

    if (!prepared.statement) {
      return { step: 'needs_staff', statements: [], addQueuedIncrement: 0 };
    }

    const markInviteStmt = opts.d1
      .prepare(
        `UPDATE group_members
            SET invite_sent_at = COALESCE(invite_sent_at, ?1)
          WHERE group_id = COALESCE(?2, (SELECT id FROM groups WHERE uid = ?5))
            AND student_id = COALESCE(?3, (SELECT id FROM students WHERE uid = ?4))`,
      )
      .bind(at, opts.group.id, opts.student.id, opts.student.uid, opts.group.uid ?? null);

    return {
      step: 'link_sent',
      statements: [prepared.statement, markInviteStmt],
      addQueuedIncrement: 0,
    };
  }

  // Step 4: adds_per_day reached -> limit_reached.
  if (opts.addsState.addedToday >= opts.sender.adds_per_day) {
    return { step: 'limit_reached', statements: [], addQueuedIncrement: 0 };
  }

  // Step 5: direct add job (`grpadd:{group_id}:{student_id}:{today}`).
  if (!isNewBatchStudent && !isNewGroup) {
    const key = `grpadd:${opts.group.id}:${opts.student.id}:${today}`;
    const existingStatus =
      opts.existingAddStatusByKey !== undefined
        ? opts.existingAddStatusByKey.get(key)
        : (
            await opts.d1
              .prepare('SELECT status FROM wa_outbox WHERE dedupe_key = ?1 LIMIT 1')
              .bind(key)
              .first<{ status: string }>()
          )?.status;

    if (existingStatus) {
      if (existingStatus === 'pending' || existingStatus === 'leased') {
        return { step: 'adding', statements: [], addQueuedIncrement: 0 };
      }
      return { step: 'needs_staff', statements: [], addQueuedIncrement: 0 };
    }
  }

  const groupTarget = opts.group.wa_group_jid ?? opts.group.invite_link ?? '';
  const job = prepareEnqueueAddMemberJob({
    d1: opts.d1,
    waSenderId: opts.sender.id,
    groupId: opts.group.id,
    groupUid: opts.group.uid ?? null,
    groupTarget,
    student: {
      id: opts.student.id,
      uid: opts.student.uid,
      code: opts.student.code,
      name: opts.student.name,
      whatsapp: opts.student.whatsapp,
      wa_blocked: opts.student.wa_blocked,
      wa_invalid: opts.student.wa_invalid,
    },
    day: today,
    actor: opts.actor,
    at,
  });

  if (!job.statement) {
    return { step: 'needs_staff', statements: [], addQueuedIncrement: 0 };
  }

  const markQueuedStmt = opts.d1
    .prepare(
      `UPDATE group_members
          SET add_queued_at = ?1,
              add_error = NULL
        WHERE group_id = COALESCE(?2, (SELECT id FROM groups WHERE uid = ?5))
          AND student_id = COALESCE(?3, (SELECT id FROM students WHERE uid = ?4))`,
    )
    .bind(at, opts.group.id, opts.student.id, opts.student.uid, opts.group.uid ?? null);

  opts.addsState.addedToday += 1;
  return {
    step: 'adding',
    statements: [job.statement, markQueuedStmt],
    addQueuedIncrement: 1,
  };
}

/**
 * Prepares batch statements to place a newly enrolled student in their matching Boys/Girls group
 * (`BR-GRP-03`, `D-113`) inside the caller's single `d1.batch()`.
 */
export async function prepareEnrolmentGroupPlacement(opts: {
  d1: D1Database;
  centralD1: D1Database;
  waSenderId: number | null;
  gender: string | null | undefined;
  enrolDate: string;
  student: {
    uid: string;
    name: string;
    whatsapp: string;
    wa_blocked: number;
    wa_invalid: number;
  };
  branchName: string;
  branchPhone: string;
  actor: { id: number | null; name: string };
  today: string;
  at: string;
}): Promise<{
  group: GroupRawRow | null;
  step: GroupStep | null;
  unplaced: 'no_group' | 'no_gender' | null;
  statements: D1PreparedStatement[];
  addQueuedIncrement: number;
}> {
  if (opts.gender !== 'male' && opts.gender !== 'female') {
    return {
      group: null,
      step: null,
      unplaced: 'no_gender',
      statements: [],
      addQueuedIncrement: 0,
    };
  }

  const group = await findActiveMatchingGroupForEnrolment(opts.d1, opts.gender, opts.enrolDate);
  if (!group) {
    return {
      group: null,
      step: null,
      unplaced: 'no_group',
      statements: [],
      addQueuedIncrement: 0,
    };
  }

  const [senderCtx, groupInviteTpl] = await Promise.all([
    loadSenderDirectAddContext(opts.centralD1, opts.waSenderId),
    opts.d1
      .prepare("SELECT body, enabled FROM wa_templates WHERE kind = 'group_invite' LIMIT 1")
      .first<{ body: string; enabled: number }>(),
  ]);

  const insertMemberStmt = opts.d1
    .prepare(
      `INSERT OR IGNORE INTO group_members (
        group_id, student_id, source, added_at, added_by, added_by_name
      ) VALUES (?1, (SELECT id FROM students WHERE uid = ?2), 'enrolment', ?3, ?4, ?5)`,
    )
    .bind(group.id, opts.student.uid, opts.at, opts.actor.id ?? 0, opts.actor.name);

  const addsState = { addedToday: senderCtx.addedToday };
  const brought = await prepareBringMemberIntoGroup({
    d1: opts.d1,
    group,
    member: { wa_added_at: null, add_queued_at: null, invite_sent_at: null },
    student: {
      id: null,
      uid: opts.student.uid,
      code: CODE_TOKEN,
      name: opts.student.name,
      whatsapp: opts.student.whatsapp,
      status: 'active',
      wa_blocked: opts.student.wa_blocked,
      wa_invalid: opts.student.wa_invalid,
    },
    sender: senderCtx.sender,
    addsState,
    branchName: opts.branchName,
    branchPhone: opts.branchPhone,
    groupInviteTemplate: groupInviteTpl ?? null,
    actor: opts.actor,
    today: opts.today,
    at: opts.at,
  });

  return {
    group,
    step: brought.step,
    unplaced: null,
    statements: [insertMemberStmt, ...brought.statements],
    addQueuedIncrement: brought.addQueuedIncrement,
  };
}
