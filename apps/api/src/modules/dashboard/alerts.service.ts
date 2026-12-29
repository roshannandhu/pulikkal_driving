import { addDays } from '@pulikkal/shared/dates';
import type { Alert, Role } from '@pulikkal/shared/types';
import { now, todayBusinessDate } from '../../lib/time';

const GATEWAY_OFFLINE_MS = 3 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface AlertBranchInfo {
  id: number;
  slug: string;
  name: string;
  wa_sender_id: number | null;
}

interface SenderAlertRow {
  id: number;
  label: string;
  status: string;
  paused: number;
  paused_reason: string | null;
  per_day: number;
}

/**
 * What the alert `GROUP_TO_ADD` counts (BR-DSH-07, BR-GRP-17, D-129): members of groups that are not archived who
 * have not joined, that is `to_add` or `link_sent` (`wa_added_at` and `add_queued_at` empty), from the day they
 * are placed. `group_count` and `group_id` (the lowest) give the link of the alert.
 */
async function groupToAddStats(
  branchD1: D1Database,
): Promise<{ count: number; group_count: number; group_id: number | null }> {
  const row = await branchD1
    .prepare(
      `SELECT COUNT(*) AS n, COUNT(DISTINCT gm.group_id) AS group_count, MIN(gm.group_id) AS group_id
         FROM group_members gm
         INNER JOIN groups g ON g.id = gm.group_id
        WHERE g.archived = 0
          AND gm.wa_added_at IS NULL
          AND gm.add_queued_at IS NULL`,
    )
    .first<{ n: number; group_count: number; group_id: number | null }>();
  return { count: Number(row?.n ?? 0), group_count: Number(row?.group_count ?? 0), group_id: row?.group_id ?? null };
}

/**
 * The count of the alert `GROUP_TO_ADD` for one branch database. The alert and the daily push `groups_not_joined`
 * (BR-PSH-08, D-129) both count with this one function.
 */
export async function countGroupToAdd(branchD1: D1Database): Promise<number> {
  return (await groupToAddStats(branchD1)).count;
}

export async function computeBranchAlerts(
  centralD1: D1Database,
  branchD1: D1Database,
  branch: AlertBranchInfo,
  actorRole: Role,
): Promise<Alert[]> {
  const alerts: Alert[] = [];
  const currentNow = now();
  const today = todayBusinessDate();
  const weekEnd = addDays(today, 7);
  const weekBack = addDays(today, -6);
  const cutoff24h = new Date(currentNow.getTime() - DAY_MS).toISOString();

  const [senderRow, lastPullKv, outboxStats, studentStats, groupToAdd, wrongGender, reconcileRow, collectionsRow] =
    await Promise.all([
      branch.wa_sender_id !== null
        ? centralD1
            .prepare(
              'SELECT id, label, status, paused, paused_reason, per_day FROM wa_senders WHERE id = ?1 LIMIT 1',
            )
            .bind(branch.wa_sender_id)
            .first<SenderAlertRow>()
        : Promise.resolve(null),
      centralD1
        .prepare("SELECT value FROM system_kv WHERE key = 'gateway.last_pull_at' LIMIT 1")
        .first<{ value: string }>(),
      branchD1
        .prepare(
          `SELECT
             COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pending,
             COALESCE(SUM(CASE WHEN status = 'failed' AND created_at >= ?1 THEN 1 ELSE 0 END), 0) AS failed_24h,
             COALESCE(SUM(CASE WHEN status = 'expired' AND created_at >= ?1 THEN 1 ELSE 0 END), 0) AS expired_24h
           FROM wa_outbox`,
        )
        .bind(cutoff24h)
        .first<{ pending: number; failed_24h: number; expired_24h: number }>(),
      branchD1
        .prepare(
          `SELECT
             COALESCE(SUM(CASE WHEN status = 'active' AND wa_invalid = 1 THEN 1 ELSE 0 END), 0) AS invalid_numbers,
             COALESCE(SUM(CASE WHEN status = 'active' AND test_date IS NOT NULL AND test_date >= ?1 AND test_date <= ?2 AND total_fee_paise > paid_paise THEN 1 ELSE 0 END), 0) AS test_soon_due,
             COALESCE(SUM(CASE WHEN status = 'active'
                                AND NOT (
                                  (category IN ('learning_licence','licence_only') AND stage = 'licence_issued')
                                  OR (category = 'learning' AND total_classes > 0 AND completed_classes >= total_classes)
                                )
                                AND NOT EXISTS (SELECT 1 FROM group_members gm WHERE gm.student_id = students.id)
                               THEN 1 ELSE 0 END), 0) AS student_no_group,
             COALESCE(SUM(CASE WHEN status = 'active'
                                AND gender IS NULL
                                AND NOT (
                                  (category IN ('learning_licence','licence_only') AND stage = 'licence_issued')
                                  OR (category = 'learning' AND total_classes > 0 AND completed_classes >= total_classes)
                                )
                                AND NOT EXISTS (SELECT 1 FROM group_members gm WHERE gm.student_id = students.id)
                               THEN 1 ELSE 0 END), 0) AS student_no_group_no_gender,
             COALESCE(SUM(CASE WHEN status = 'active'
                                AND category IN ('learning_licence','learning')
                                AND NOT (category = 'learning_licence' AND stage = 'licence_issued')
                                AND NOT (category = 'learning' AND total_classes > 0 AND completed_classes >= total_classes)
                                AND instructor_staff_id IS NULL
                               THEN 1 ELSE 0 END), 0) AS no_instructor,
             COALESCE(SUM(CASE WHEN status = 'active'
                                AND category IN ('learning_licence','licence_only')
                                AND stage = 'test_failed'
                               THEN 1 ELSE 0 END), 0) AS test_failed,
             COALESCE(SUM(CASE WHEN status = 'active'
                                AND category IN ('learning_licence','licence_only')
                                AND stage = 'test_passed'
                               THEN 1 ELSE 0 END), 0) AS test_passed,
             COALESCE(SUM(CASE WHEN status = 'active'
                                AND category IN ('learning_licence','licence_only')
                                AND stage = 'licence_issued'
                                AND licence_issued_on IS NOT NULL
                                AND licence_issued_on >= ?3
                                AND licence_issued_on <= ?1
                               THEN 1 ELSE 0 END), 0) AS licence_issued_recent
           FROM students`,
        )
        .bind(today, weekEnd, weekBack)
        .first<{
          invalid_numbers: number;
          test_soon_due: number;
          student_no_group: number;
          student_no_group_no_gender: number;
          no_instructor: number;
          test_failed: number;
          test_passed: number;
          licence_issued_recent: number;
        }>(),
      groupToAddStats(branchD1),
      branchD1
        .prepare(
          // BR-DSH-07, D-129: current students whose gender differs from the group's, in a group that is not archived.
          `SELECT COUNT(*) AS n
             FROM students s
             INNER JOIN group_members gm ON gm.student_id = s.id
             INNER JOIN groups g ON g.id = gm.group_id
            WHERE s.status = 'active'
              AND s.gender IS NOT NULL
              AND s.gender != g.gender
              AND g.archived = 0
              AND NOT (
                (s.category IN ('learning_licence','licence_only') AND s.stage = 'licence_issued')
                OR (s.category = 'learning' AND s.total_classes > 0 AND s.completed_classes >= s.total_classes)
              )`,
        )
        .first<{ n: number }>(),
      actorRole === 'super_admin'
        ? branchD1
            .prepare(
              `SELECT COUNT(*) AS mismatch_count
                 FROM audit_log
                WHERE action = 'reconcile.mismatch'
                  AND id > COALESCE((SELECT MAX(id) FROM audit_log WHERE action = 'reconcile.ok'), 0)`,
            )
            .first<{ mismatch_count: number }>()
        : Promise.resolve(null),
      branchD1
        .prepare("SELECT COUNT(*) AS n FROM pending_collections WHERE status = 'pending'")
        .first<{ n: number }>(),
    ]);

  const slug = branch.slug;

  if (!senderRow) {
    alerts.push({
      code: 'WA_NO_SENDER',
      level: 'warning',
      count: null,
      message: 'No WhatsApp number is assigned to this branch.',
      link: `/b/${slug}/whatsapp`,
    });
  } else {
    if (senderRow.status !== 'connected') {
      alerts.push({
        code: 'WA_DISCONNECTED',
        level: 'warning',
        count: null,
        message: `WhatsApp number "${senderRow.label}" is not connected.`,
        link: `/b/${slug}/whatsapp`,
      });
    }
    const lastPullMs = lastPullKv?.value ? Date.parse(lastPullKv.value) : NaN;
    if (!lastPullKv?.value || Number.isNaN(lastPullMs) || currentNow.getTime() - lastPullMs > GATEWAY_OFFLINE_MS) {
      alerts.push({
        code: 'WA_GATEWAY_OFFLINE',
        level: 'warning',
        count: null,
        message: 'WhatsApp gateway has not pulled in more than 3 minutes.',
        link: `/b/${slug}/whatsapp`,
      });
    }
    if (senderRow.paused === 1) {
      alerts.push({
        code: 'WA_PAUSED',
        level: 'warning',
        count: null,
        message: senderRow.paused_reason
          ? `WhatsApp sender is paused (${senderRow.paused_reason}).`
          : 'WhatsApp sender is paused.',
        link: `/b/${slug}/whatsapp`,
      });
    }
  }

  const failed24h = Number(outboxStats?.failed_24h ?? 0);
  if (failed24h > 0) {
    alerts.push({
      code: 'WA_FAILED',
      level: 'danger',
      count: failed24h,
      message: `${failed24h} WhatsApp ${failed24h === 1 ? 'message' : 'messages'} failed in the last 24 hours.`,
      link: `/b/${slug}/whatsapp?status=failed`,
    });
  }

  const expired24h = Number(outboxStats?.expired_24h ?? 0);
  if (expired24h > 0) {
    alerts.push({
      code: 'WA_EXPIRED',
      level: 'warning',
      count: expired24h,
      message: `${expired24h} WhatsApp ${expired24h === 1 ? 'message' : 'messages'} expired unsent in the last 24 hours.`,
      link: `/b/${slug}/whatsapp?status=expired`,
    });
  }

  const pending = Number(outboxStats?.pending ?? 0);
  if (senderRow && pending > senderRow.per_day) {
    alerts.push({
      code: 'WA_QUEUE_LONG',
      level: 'warning',
      count: pending,
      message: `${pending} messages queued, above daily limit (${senderRow.per_day}).`,
      link: `/b/${slug}/whatsapp`,
    });
  }

  const invalidNumbers = Number(studentStats?.invalid_numbers ?? 0);
  if (invalidNumbers > 0) {
    alerts.push({
      code: 'WA_INVALID_NUMBERS',
      level: 'warning',
      count: invalidNumbers,
      message: `${invalidNumbers} active ${invalidNumbers === 1 ? 'student has' : 'students have'} an invalid WhatsApp number.`,
      link: `/b/${slug}/students`,
    });
  }

  const testSoonDue = Number(studentStats?.test_soon_due ?? 0);
  if (testSoonDue > 0) {
    alerts.push({
      code: 'TEST_SOON_DUE',
      level: 'warning',
      count: testSoonDue,
      message: `${testSoonDue} ${testSoonDue === 1 ? 'student has' : 'students have'} a test within 7 days with fees due.`,
      link: `/b/${slug}/dues?test_within_days=7`,
    });
  }

  const studentNoGroup = Number(studentStats?.student_no_group ?? 0);
  if (studentNoGroup > 0) {
    // D-129: a student with no gender cannot be put in a group until it is set (BR-GRP-05), so the message says so.
    const noGender = Number(studentStats?.student_no_group_no_gender ?? 0);
    alerts.push({
      code: 'STUDENT_NO_GROUP',
      level: 'info',
      count: studentNoGroup,
      message:
        `${studentNoGroup} current ${studentNoGroup === 1 ? 'student is' : 'students are'} not in a WhatsApp group.` +
        (noGender > 0 ? ` ${noGender} ${noGender === 1 ? 'needs' : 'need'} their gender set first.` : ''),
      link: `/b/${slug}/students?group_id=none`,
    });
  }

  // D-129: members who have not joined, links sent included, from the day they are placed. The link opens the
  // group when they are all in one, otherwise the groups screen ("Bring in" is on the group page).
  if (groupToAdd.count > 0) {
    const n = groupToAdd.count;
    alerts.push({
      code: 'GROUP_TO_ADD',
      level: 'info',
      count: n,
      message: `${n} ${n === 1 ? 'student has' : 'students have'} not joined their WhatsApp group.`,
      link:
        groupToAdd.group_count === 1 ? `/b/${slug}/groups/${groupToAdd.group_id}` : `/b/${slug}/groups`,
    });
  }

  const wrongGenderCount = Number(wrongGender?.n ?? 0);
  if (wrongGenderCount > 0) {
    alerts.push({
      code: 'GROUP_WRONG_GENDER',
      level: 'warning',
      count: wrongGenderCount,
      message: `${wrongGenderCount} ${wrongGenderCount === 1 ? 'student is' : 'students are'} in a group of the other gender.`,
      link: `/b/${slug}/groups`,
    });
  }

  const noInstructor = Number(studentStats?.no_instructor ?? 0);
  if (noInstructor > 0) {
    alerts.push({
      code: 'NO_INSTRUCTOR',
      level: 'info',
      count: noInstructor,
      message: `${noInstructor} current ${noInstructor === 1 ? 'student has' : 'students have'} no instructor assigned.`,
      link: `/b/${slug}/students`,
    });
  }

  // BR-FEE-19, BR-DSH-07, D-133: collections of instructors that wait for approval.
  const toApprove = Number(collectionsRow?.n ?? 0);
  if (toApprove > 0) {
    alerts.push({
      code: 'COLLECTIONS_TO_APPROVE',
      level: 'warning',
      count: toApprove,
      message:
        toApprove === 1
          ? '1 collection is waiting for your approval.'
          : `${toApprove} collections are waiting for your approval.`,
      link: `/b/${slug}/payments`,
    });
  }

  const testFailed = Number(studentStats?.test_failed ?? 0);
  if (testFailed > 0) {
    alerts.push({
      code: 'TEST_FAILED',
      level: 'warning',
      count: testFailed,
      message: `${testFailed} ${testFailed === 1 ? 'student' : 'students'} failed the driving test. Set a new test date.`,
      link: `/b/${slug}/students?stage=test_failed`,
    });
  }

  const testPassed = Number(studentStats?.test_passed ?? 0);
  if (testPassed > 0) {
    alerts.push({
      code: 'TEST_PASSED',
      level: 'info',
      count: testPassed,
      message: `${testPassed} ${testPassed === 1 ? 'student' : 'students'} passed the driving test. Record the licence when it is issued.`,
      link: `/b/${slug}/students?stage=test_passed`,
    });
  }

  const licenceIssuedRecent = Number(studentStats?.licence_issued_recent ?? 0);
  if (licenceIssuedRecent > 0) {
    alerts.push({
      code: 'LICENCE_ISSUED_RECENT',
      level: 'info',
      count: licenceIssuedRecent,
      message: `${licenceIssuedRecent} ${licenceIssuedRecent === 1 ? 'licence was' : 'licences were'} issued in the last 7 days. Check the balance and close the file.`,
      link: `/b/${slug}/past-students`,
    });
  }

  if (actorRole === 'super_admin' && Number(reconcileRow?.mismatch_count ?? 0) > 0) {
    alerts.push({
      code: 'RECONCILE_MISMATCH',
      level: 'danger',
      count: Number(reconcileRow!.mismatch_count),
      message: 'Nightly reconcile check found a balance or class mismatch.',
      link: `/b/${slug}/audit`,
    });
  }

  return alerts;
}
