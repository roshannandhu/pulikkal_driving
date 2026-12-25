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
  const cutoff24h = new Date(currentNow.getTime() - DAY_MS).toISOString();

  const [senderRow, lastPullKv, outboxStats, studentStats, groupStats, reconcileRow] =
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
             COALESCE(SUM(CASE WHEN status = 'active' AND learners_passed_on IS NOT NULL
                                AND NOT (category IN ('learning_licence','licence_only') AND stage = 'licence_issued')
                                AND NOT EXISTS (SELECT 1 FROM group_members gm WHERE gm.student_id = students.id)
                               THEN 1 ELSE 0 END), 0) AS passed_no_group,
             COALESCE(SUM(CASE WHEN status = 'active'
                                AND category IN ('learning_licence','learning')
                                AND NOT (category = 'learning_licence' AND stage = 'licence_issued')
                                AND NOT (category = 'learning' AND total_classes > 0 AND completed_classes >= total_classes)
                                AND instructor_staff_id IS NULL
                               THEN 1 ELSE 0 END), 0) AS no_instructor
           FROM students`,
        )
        .bind(today, weekEnd)
        .first<{
          invalid_numbers: number;
          test_soon_due: number;
          passed_no_group: number;
          no_instructor: number;
        }>(),
      branchD1
        .prepare(
          `SELECT
             (SELECT COUNT(*) FROM groups WHERE archived = 0 AND wa_status = 'failed') AS group_failed,
             (SELECT COUNT(*)
                FROM group_members gm
                INNER JOIN groups g ON g.id = gm.group_id
               WHERE g.archived = 0
                 AND gm.wa_added_at IS NULL
                 AND gm.add_queued_at IS NULL
                 AND gm.invite_sent_at IS NULL) AS group_to_add`,
        )
        .first<{ group_failed: number; group_to_add: number }>(),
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

  const passedNoGroup = Number(studentStats?.passed_no_group ?? 0);
  if (passedNoGroup > 0) {
    alerts.push({
      code: 'PASSED_NO_GROUP',
      level: 'info',
      count: passedNoGroup,
      message: `${passedNoGroup} passed ${passedNoGroup === 1 ? 'student is' : 'students are'} not in a WhatsApp group.`,
      link: `/b/${slug}/groups`,
    });
  }

  const groupFailed = Number(groupStats?.group_failed ?? 0);
  if (groupFailed > 0) {
    alerts.push({
      code: 'GROUP_FAILED',
      level: 'danger',
      count: groupFailed,
      message: `${groupFailed} WhatsApp ${groupFailed === 1 ? 'group failed' : 'groups failed'} to create.`,
      link: `/b/${slug}/groups`,
    });
  }

  const groupToAdd = Number(groupStats?.group_to_add ?? 0);
  if (groupToAdd > 0) {
    alerts.push({
      code: 'GROUP_TO_ADD',
      level: 'info',
      count: groupToAdd,
      message: `${groupToAdd} ${groupToAdd === 1 ? 'student needs' : 'students need'} adding to a WhatsApp group.`,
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
