import { addDays, todayIST } from '@pulikkal/shared/dates';
import type { Reminder } from '@pulikkal/shared/types';
import { eq } from 'drizzle-orm';
import { branches } from '../db/central.schema';
import { createBranchDb, createCentralDb } from '../db/client';
import { runDailyStepIfDue } from '../db/reconcile';
import type { Env } from '../env';
import { now } from '../lib/time';
import { openBranchD1ByBinding } from '../middleware/branch';
import { runBranchPushScan, runCentralPushScan } from '../modules/push/scan';
import type { PushLogFn } from '../modules/push/send';
import {
  loadSafetyClassGroups,
  safetyGroupTarget,
  safetyMessageValues,
} from '../modules/safety/service';
import { getBranchSettings } from '../modules/settings/service';
import {
  prepareEnqueue,
  prepareEnqueueCheckMembersJob,
  prepareEnqueueSafetyGroupMessage,
} from './enqueue';
import { istDayHourMin } from './limits';

const IST_OFFSET_MS = 330 * 60_000;
const STALE_LEASE_MS = 10 * 60_000;
// BR-WA-64: the daily group check runs from 09:00 up to, not including, 21:00 IST.
const GROUP_CHECK_FROM_MIN = 9 * 60;
const GROUP_CHECK_TO_MIN = 21 * 60;

function hhmmToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  return Number(hStr ?? 0) * 60 + Number(mStr ?? 0);
}

function istDateTimeUtcMs(date: string, hhmm: string): number {
  return Date.parse(`${date}T${hhmm}:00.000Z`) - IST_OFFSET_MS;
}

export interface SchedulerRunOptions {
  pushFetch?: typeof fetch;
  /** The fetch used for the gateway's health address (D-146); tests pass a fake. */
  gatewayFetch?: typeof fetch;
  gatewayPingTimeoutMs?: number;
  onBranchPass?: (branchSlug: string) => void | Promise<void>;
  onBranchPushScan?: (branchSlug: string) => void | Promise<void>;
  logError?: PushLogFn;
}

const GATEWAY_PING_TIMEOUT_MS = 60_000;

/**
 * D-146: one GET to `GATEWAY_HEALTH_URL` wakes a sleeping free Render gateway (`02` section 8).
 * The answer and any error are ignored: the next 5-minute run simply tries again.
 */
async function pingGateway(env: Env, fetchFn: typeof fetch, timeoutMs: number): Promise<void> {
  const url = env.GATEWAY_HEALTH_URL?.trim();
  if (!url) return;
  try {
    const res = await fetchFn(url, {
      method: 'GET',
      headers: { 'User-Agent': 'PulikkalERP/1.0 (keep-awake)' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    await res.body?.cancel();
  } catch {
    // Asleep for longer than the time-out, or unreachable.
  }
}

function defaultSchedulerLog(event: string, fields: Record<string, unknown>): void {
  console.error(JSON.stringify({ event, ...fields }));
}

/**
 * The daily "Check who joined" (`BR-WA-64`, `D-129`). One `check_members` job for each group that is
 * not archived and has an invite link, at the first run of an IST day from 09:00 to before 21:00.
 * The caller has already checked the sender and `settings.groups.auto_check`.
 * The jobs go first (`INSERT OR IGNORE`, key `grpcheck:{group_id}:{day-hour}`), the marker after them:
 * a failure in between only means the next 5-minute run tries again.
 */
async function queueDailyGroupCheck(
  env: Env,
  d1: D1Database,
  slug: string,
  waSenderId: number,
  currentNow: Date,
  actor: { id: number | null; name: string | null },
): Promise<void> {
  const { day, hour, minOfDay } = istDayHourMin(currentNow);
  if (minOfDay < GROUP_CHECK_FROM_MIN || minOfDay >= GROUP_CHECK_TO_MIN) return;

  const markerKey = `groups.auto_check.${slug}`;
  const marker = await env.DB_CENTRAL.prepare('SELECT value FROM system_kv WHERE key = ?1')
    .bind(markerKey)
    .first<{ value: string }>();
  if (marker?.value === day) return;

  const at = currentNow.toISOString();
  const hourKey = `${day}-${String(hour).padStart(2, '0')}`;
  const groupRows = await d1
    .prepare('SELECT id, wa_group_jid, invite_link FROM groups WHERE archived = 0 AND invite_link IS NOT NULL')
    .all<{ id: number; wa_group_jid: string | null; invite_link: string }>();
  const jobStmts: D1PreparedStatement[] = [];
  for (const g of groupRows.results) {
    const job = prepareEnqueueCheckMembersJob({
      d1,
      waSenderId,
      groupId: g.id,
      groupTarget: g.wa_group_jid ?? g.invite_link,
      hourKey,
      actor,
      at,
    });
    if (job.statement) jobStmts.push(job.statement);
  }
  if (jobStmts.length > 0) await d1.batch(jobStmts);

  await env.DB_CENTRAL.prepare(
    `INSERT INTO system_kv (key, value, updated_at)
     VALUES (?1, ?2, ?3)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  )
    .bind(markerKey, day, at)
    .run();
}

/**
 * Scheduled housekeeping across all 7 steps (`docs/06 §10`, `docs/02 §4.3`, `BR-WA-60`, `D-119`):
 * 1. Return stale leases (> 10 min) back to pending.
 * 2. Expire outbox rows whose lifetime has elapsed.
 * 3. Queue automatic balance reminders (`BR-WA-44`).
 * 4. Queue Road Safety Class reminders (`BR-WA-47`).
 * 5. Queue day-before learner's & driving test reminders (`BR-WA-63`, `D-107`).
 * 6. Queue the daily group check, only while `settings.groups.auto_check` is on (`BR-WA-64`, `D-129`).
 * 7. Run push notification scan for the branch (`BR-PSH-01..12`), inside its own try/catch.
 */
export async function runScheduledWaHousekeeping(
  env: Env,
  currentNow: Date = now(),
  options: SchedulerRunOptions = {},
): Promise<void> {
  const logError = options.logError ?? defaultSchedulerLog;
  // D-146: started first and awaited last, so a slow wake-up holds back no step.
  const gatewayPing = pingGateway(
    env,
    options.gatewayFetch ?? fetch,
    options.gatewayPingTimeoutMs ?? GATEWAY_PING_TIMEOUT_MS,
  );
  const centralDb = createCentralDb(env.DB_CENTRAL);
  const activeBranches = await centralDb.select().from(branches).where(eq(branches.active, 1));

  const at = currentNow.toISOString();
  const currentMs = currentNow.getTime();
  const staleCutoff = new Date(currentMs - STALE_LEASE_MS).toISOString();
  const today = todayIST(currentNow);
  const tomorrow = addDays(today, 1);
  const { minOfDay } = istDayHourMin(currentNow);

  for (const branch of activeBranches) {
    try {
      await options.onBranchPass?.(branch.slug);
      const d1 = openBranchD1ByBinding(env, branch.db_binding);
      if (!d1) continue;

      // Steps 1 & 2 always run even when no sender is assigned yet.
      await d1.batch([
        d1
          .prepare(
            `UPDATE wa_outbox
                SET status = 'pending',
                    lease_token = NULL,
                    leased_at = NULL
              WHERE status = 'leased'
                AND leased_at IS NOT NULL
                AND leased_at <= ?1`,
          )
          .bind(staleCutoff),
        d1
          .prepare(
            `UPDATE group_members
                SET add_queued_at = NULL,
                    add_error = 'failed'
              WHERE EXISTS (
                SELECT 1 FROM wa_outbox o
                 WHERE o.job = 'add_member'
                   AND o.status = 'pending'
                   AND o.expires_at IS NOT NULL
                   AND o.expires_at <= ?1
                   AND o.related_id = group_members.group_id
                   AND o.student_id = group_members.student_id
              )`,
          )
          .bind(at),
        d1
          .prepare(
            `UPDATE wa_outbox
                SET status = 'expired'
              WHERE status = 'pending'
                AND expires_at IS NOT NULL
                AND expires_at <= ?1`,
          )
          .bind(at),
      ]);

      if (branch.wa_sender_id !== null) {
        const branchDb = createBranchDb(d1);
        const [settings, templateRows] = await Promise.all([
          getBranchSettings(branchDb),
          d1
            .prepare(
              `SELECT kind, body, enabled FROM wa_templates
               WHERE kind IN ('fee_reminder', 'safety_class_reminder', 'learners_test_reminder', 'driving_test_reminder')`,
            )
            .all<{ kind: string; body: string; enabled: number }>(),
        ]);
        const tplByKind = new Map(
          templateRows.results.map((r) => [r.kind, { body: r.body, enabled: r.enabled }]),
        );

        const actor = { id: null, name: 'Scheduler' };
        const queueStmts: D1PreparedStatement[] = [];

        // Step 3: Automatic balance reminders (BR-WA-44).
        const feeTpl = tplByKind.get('fee_reminder') ?? null;
        if (
          settings.fee_reminder.enabled &&
          feeTpl?.enabled === 1 &&
          minOfDay >= hhmmToMinutes(settings.fee_reminder.send_time) &&
          settings.fee_reminder.days_before.length > 0
        ) {
          const targetDates = settings.fee_reminder.days_before.map((d) => addDays(today, d));
          const feeCandidates = await d1
            .prepare(
              `SELECT id, uid, code, name, whatsapp, total_fee_paise, paid_paise, test_date, wa_blocked, wa_invalid
               FROM students
               WHERE status = 'active'
                 AND test_date IN (SELECT value FROM json_each(?1))
                 AND total_fee_paise > paid_paise
                 AND stage NOT IN ('test_passed', 'licence_issued')
                 AND wa_blocked = 0
                 AND wa_invalid = 0`,
            )
            .bind(JSON.stringify(targetDates))
            .all<{
              id: number;
              uid: string;
              code: string;
              name: string;
              whatsapp: string;
              total_fee_paise: number;
              paid_paise: number;
              test_date: string | null;
              wa_blocked: number;
              wa_invalid: number;
            }>();

          for (const s of feeCandidates.results) {
            const prep = await prepareEnqueue({
              d1,
              waSenderId: branch.wa_sender_id,
              kind: 'fee_reminder',
              student: s,
              values: {
                branch_name: settings.profile.name,
                branch_phone: settings.profile.phone,
                balance_paise: Math.max(0, s.total_fee_paise - s.paid_paise),
                test_date: s.test_date ?? '',
              },
              dedupeKey: `fee:${s.id}:${today}`,
              actor,
              relatedType: 'student',
              relatedId: s.id,
              at,
              templateOverride: feeTpl,
            });
            if (prep.statement) queueStmts.push(prep.statement);
          }
    }

    // Step 4: Road Safety Class reminders (BR-WA-47).
    const safetyTpl = tplByKind.get('safety_class_reminder') ?? null;
    if (safetyTpl?.enabled === 1) {
      const classesRes = await d1
        .prepare(
          `SELECT id, name, class_date, start_time, place, reminders_json, change_stamp
           FROM safety_classes
           WHERE status = 'scheduled'
             AND class_date >= ?1`,
        )
        .bind(today)
        .all<{
          id: number;
          name: string;
          class_date: string;
          start_time: string;
          place: string | null;
          reminders_json: string;
          change_stamp: number;
        }>();

      for (const cls of classesRes.results) {
        const classStartMs = istDateTimeUtcMs(cls.class_date, cls.start_time);
        if (currentMs >= classStartMs) continue;

        let reminders: Reminder[] = [];
        try {
          reminders = JSON.parse(cls.reminders_json) as Reminder[];
        } catch {
          reminders = [];
        }

        let latestDue: { index: number; dueMs: number } | null = null;
        for (let idx = 0; idx < reminders.length; idx += 1) {
          const rem = reminders[idx]!;
          const dueDate = addDays(cls.class_date, -rem.days_before);
          const dueMs = istDateTimeUtcMs(dueDate, rem.time);
          if (dueMs > classStartMs || dueMs > currentMs) continue;
          if (!latestDue || dueMs >= latestDue.dueMs) {
            latestDue = { index: idx, dueMs };
          }
        }
        if (!latestDue) continue;

        // D-143: the reminder is posted once in each group of the class, never to a phone.
        const classGroups = await loadSafetyClassGroups(d1, cls.id);
        const classExpiry = new Date(classStartMs).toISOString();
        for (const group of classGroups) {
          const target = safetyGroupTarget(group);
          if (!target) continue;
          // A reminder already due when the group was linked is not sent to it: the first message covered it.
          if (latestDue.dueMs <= Date.parse(group.linked_at)) continue;
          const prep = prepareEnqueueSafetyGroupMessage({
            d1,
            waSenderId: branch.wa_sender_id,
            kind: 'safety_class_reminder',
            template: safetyTpl,
            group: { id: group.id, target },
            classId: cls.id,
            values: safetyMessageValues(settings.profile, cls),
            dedupeKey: `safety:${cls.id}:${cls.change_stamp}:${latestDue.index}:g${group.id}`,
            expiresAt: classExpiry,
            actor,
            at,
          });
          if (prep.statement) queueStmts.push(prep.statement);
        }
      }
    }

    // Step 5: Test reminders (BR-WA-63, D-107).
    const learnersTpl = tplByKind.get('learners_test_reminder') ?? null;
    const drivingTpl = tplByKind.get('driving_test_reminder') ?? null;
    if (
      settings.test_reminder.enabled &&
      minOfDay >= hhmmToMinutes(settings.test_reminder.send_time)
    ) {
      const tomorrowExpiry = new Date(istDateTimeUtcMs(tomorrow, '09:00')).toISOString();

      if (learnersTpl?.enabled === 1) {
        const learnersCandidates = await d1
          .prepare(
            `SELECT id, uid, code, name, whatsapp, learners_test_date, wa_blocked, wa_invalid
             FROM students
             WHERE status = 'active'
               AND learners_test_date = ?1
               AND learners_passed_on IS NULL
               AND wa_blocked = 0
               AND wa_invalid = 0`,
          )
          .bind(tomorrow)
          .all<{
            id: number;
            uid: string;
            code: string;
            name: string;
            whatsapp: string;
            learners_test_date: string | null;
            wa_blocked: number;
            wa_invalid: number;
          }>();

        for (const s of learnersCandidates.results) {
          const prep = await prepareEnqueue({
            d1,
            waSenderId: branch.wa_sender_id,
            kind: 'learners_test_reminder',
            student: s,
            values: {
              branch_name: settings.profile.name,
              branch_phone: settings.profile.phone,
              learners_test_date: s.learners_test_date ?? tomorrow,
            },
            dedupeKey: `ltest:${s.id}:${tomorrow}`,
            actor,
            relatedType: 'student',
            relatedId: s.id,
            expiresAt: tomorrowExpiry,
            at,
            templateOverride: learnersTpl,
          });
          if (prep.statement) queueStmts.push(prep.statement);
        }
      }

      if (drivingTpl?.enabled === 1) {
        const drivingCandidates = await d1
          .prepare(
            `SELECT id, uid, code, name, whatsapp, test_date, total_fee_paise, paid_paise, wa_blocked, wa_invalid
             FROM students
             WHERE status = 'active'
               AND test_date = ?1
               AND stage = 'test_scheduled'
               AND wa_blocked = 0
               AND wa_invalid = 0`,
          )
          .bind(tomorrow)
          .all<{
            id: number;
            uid: string;
            code: string;
            name: string;
            whatsapp: string;
            test_date: string | null;
            total_fee_paise: number;
            paid_paise: number;
            wa_blocked: number;
            wa_invalid: number;
          }>();

        for (const s of drivingCandidates.results) {
          const prep = await prepareEnqueue({
            d1,
            waSenderId: branch.wa_sender_id,
            kind: 'driving_test_reminder',
            student: s,
            values: {
              branch_name: settings.profile.name,
              branch_phone: settings.profile.phone,
              test_date: s.test_date ?? tomorrow,
              balance_paise: Math.max(0, s.total_fee_paise - s.paid_paise),
            },
            dedupeKey: `dtest:${s.id}:${tomorrow}`,
            actor,
            relatedType: 'student',
            relatedId: s.id,
            expiresAt: tomorrowExpiry,
            at,
            templateOverride: drivingTpl,
          });
          if (prep.statement) queueStmts.push(prep.statement);
        }
      }
    }

        if (queueStmts.length > 0) {
          await d1.batch(queueStmts);
        }

        // Step 6: the daily group check (BR-WA-64, D-129). After the reminders are saved; a failure goes to
        // this branch's catch below, so the other branch still runs.
        if (settings.groups.auto_check) {
          await queueDailyGroupCheck(env, d1, branch.slug, branch.wa_sender_id, currentNow, actor);
        }
      }

      // Step 7: Branch push scan runs last in its own try/catch so push errors never stop WA.
      try {
        await options.onBranchPushScan?.(branch.slug);
        await runBranchPushScan(env.DB_CENTRAL, d1, branch, currentNow, {
          pushFetch: options.pushFetch,
          logError,
        });
      } catch (err) {
        logError('scheduler.branch_push_failed', {
          branch: branch.slug,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    } catch (err) {
      logError('scheduler.branch_failed', {
        branch: branch.slug,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  try {
    await runCentralPushScan(env.DB_CENTRAL, currentNow, {
      pushFetch: options.pushFetch,
      logError,
    });
  } catch (err) {
    logError('scheduler.central_push_failed', {
      branch: 'central',
      error: err instanceof Error ? err.message : String(err),
    });
  }

  // Daily clean-up & cache check once a day at 03:00 IST (BR-WA-61, BR-DSH-06).
  if (minOfDay >= 180 && minOfDay < 185) {
    await runDailyStepIfDue(env, currentNow);
  }

  await gatewayPing;
}
