import { groupSchema } from '@pulikkal/shared/schemas/groups';
import type { Group, GroupStep } from '@pulikkal/shared/types';
import { now, nowISO, todayBusinessDate } from '../../lib/time';
import {
  prepareEnqueue,
  prepareEnqueueAddMemberJob,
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

/**
 * Single implementation of BR-GRP-04 (D-103): brings one group member into their WhatsApp group.
 * Callers execute returned statements in their branch batch, and if `addQueuedIncrement > 0`
 * increment `wa_send_counts.adds` in central DB immediately afterwards (`BR-WA-52`).
 */
export async function prepareBringMemberIntoGroup(opts: {
  d1: D1Database;
  group: Pick<GroupRawRow, 'id' | 'name' | 'wa_status' | 'wa_group_jid' | 'invite_link'>;
  member: {
    wa_added_at: string | null;
    add_queued_at: string | null;
    invite_sent_at: string | null;
  };
  student: {
    id: number;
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
  if (opts.sender.adds_per_day <= 0) {
    const dedupeKey = `invite:${opts.group.id}:${opts.student.id}:${today}`;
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
          WHERE group_id = ?2 AND student_id = ?3`,
      )
      .bind(at, opts.group.id, opts.student.id);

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
  const existingAddToday = await opts.d1
    .prepare('SELECT status FROM wa_outbox WHERE dedupe_key = ?1 LIMIT 1')
    .bind(`grpadd:${opts.group.id}:${opts.student.id}:${today}`)
    .first<{ status: string }>();

  if (existingAddToday) {
    if (existingAddToday.status === 'pending' || existingAddToday.status === 'leased') {
      return { step: 'adding', statements: [], addQueuedIncrement: 0 };
    }
    return { step: 'needs_staff', statements: [], addQueuedIncrement: 0 };
  }

  const groupTarget = opts.group.wa_group_jid ?? opts.group.invite_link ?? '';
  const job = prepareEnqueueAddMemberJob({
    d1: opts.d1,
    waSenderId: opts.sender.id,
    groupId: opts.group.id,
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
        WHERE group_id = ?2 AND student_id = ?3`,
    )
    .bind(at, opts.group.id, opts.student.id);

  opts.addsState.addedToday += 1;
  return {
    step: 'adding',
    statements: [job.statement, markQueuedStmt],
    addQueuedIncrement: 1,
  };
}
