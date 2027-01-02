import { addDays, todayIST } from '@pulikkal/shared/dates';
import { eq } from 'drizzle-orm';
import { auditLog, idempotencyKeys } from './branch.schema';
import { branches, desktopHandoffs, sessions, systemKv, waSendCounts } from './central.schema';
import { createBranchDb, createCentralDb } from './client';
import type { Env } from '../env';
import { now } from '../lib/time';
import { openBranchD1ByBinding } from '../middleware/branch';

export interface ReconcileBranchResult {
  branch_slug: string;
  paid_mismatches: number;
  class_mismatches: number;
  deleted_idempotency_keys: number;
}

export interface ReconcileRunSummary {
  ran_at: string;
  day_ist: string;
  deleted_sessions: number;
  deleted_desktop_handoffs: number;
  deleted_login_codes: number;
  deleted_wa_send_counts: number;
  branches: ReconcileBranchResult[];
}

interface PaidMismatchRow {
  id: number;
  code: string;
  paid_paise: number;
  ledger_paid: number;
}

interface ClassMismatchRow {
  id: number;
  code: string;
  completed_classes: number;
  ledger_classes: number;
  ground_completed: number;
  ledger_ground: number;
}

/**
 * Deletes stale central cleanup rows (`BR-WA-61`, `P6-T07`):
 * - expired `sessions` (`expires_at < at`)
 * - expired `desktop_handoffs` (`expires_at < at`)
 * - expired `login_codes` (`expires_at < at`, D-131)
 * - `wa_send_counts` older than 60 IST days
 */
export async function runCentralDailyCleanup(
  env: Env,
  currentNow: Date = now(),
): Promise<{
  deleted_sessions: number;
  deleted_desktop_handoffs: number;
  deleted_login_codes: number;
  deleted_wa_send_counts: number;
}> {
  const at = currentNow.toISOString();
  const cutoffCountsDay = addDays(todayIST(currentNow), -60);

  const [sessionsRes, handoffsRes, codesRes, countsRes] = await env.DB_CENTRAL.batch([
    env.DB_CENTRAL.prepare('DELETE FROM sessions WHERE expires_at < ?1').bind(at),
    env.DB_CENTRAL.prepare('DELETE FROM desktop_handoffs WHERE expires_at < ?1').bind(at),
    env.DB_CENTRAL.prepare('DELETE FROM login_codes WHERE expires_at < ?1').bind(at),
    env.DB_CENTRAL.prepare('DELETE FROM wa_send_counts WHERE day < ?1').bind(cutoffCountsDay),
  ]);

  return {
    deleted_sessions: Number(sessionsRes.meta?.changes ?? 0),
    deleted_desktop_handoffs: Number(handoffsRes.meta?.changes ?? 0),
    deleted_login_codes: Number(codesRes.meta?.changes ?? 0),
    deleted_wa_send_counts: Number(countsRes.meta?.changes ?? 0),
  };
}

/**
 * Cleans `idempotency_keys` older than 48 hours and checks the cached columns against their
 * immutable ledgers (`docs/03 §6`, `BR-DSH-06`, `BR-WA-61`): paid, classes, and ground classes (D-147).
 * Never modifies `students.paid_paise`, `students.completed_classes` or `students.ground_completed`.
 */
export async function runBranchDailyReconcile(
  d1: D1Database,
  branchSlug: string,
  currentNow: Date = now(),
): Promise<ReconcileBranchResult> {
  const at = currentNow.toISOString();
  const cutoffKeysAt = new Date(currentNow.getTime() - 48 * 3600_000).toISOString();

  const [paidMismatchesRes, classMismatchesRes, deletedKeysRes] = await Promise.all([
    d1
      .prepare(
        `SELECT s.id,
                s.code,
                s.paid_paise,
                COALESCE(p.paid, 0) AS ledger_paid
           FROM students s
           LEFT JOIN (
             SELECT student_id,
                    SUM(CASE kind WHEN 'payment' THEN amount_paise ELSE -amount_paise END) AS paid
               FROM payments
              WHERE voided_at IS NULL
              GROUP BY student_id
           ) p ON p.student_id = s.id
          WHERE s.paid_paise <> COALESCE(p.paid, 0)`,
      )
      .all<PaidMismatchRow>(),
    d1
      .prepare(
        `SELECT s.id,
                s.code,
                s.completed_classes,
                COALESCE(c.total_classes, 0) AS ledger_classes,
                s.ground_completed,
                COALESCE(c.ground_classes, 0) AS ledger_ground
           FROM students s
           LEFT JOIN (
             SELECT student_id,
                    SUM(delta) AS total_classes,
                    SUM(CASE WHEN class_type = 'ground' THEN delta ELSE 0 END) AS ground_classes
               FROM class_log
              GROUP BY student_id
           ) c ON c.student_id = s.id
          WHERE s.completed_classes <> COALESCE(c.total_classes, 0)
             OR s.ground_completed <> COALESCE(c.ground_classes, 0)`,
      )
      .all<ClassMismatchRow>(),
    d1.prepare('DELETE FROM idempotency_keys WHERE created_at < ?1').bind(cutoffKeysAt).run(),
  ]);

  const paidRows = paidMismatchesRes.results ?? [];
  const classRows = classMismatchesRes.results ?? [];
  const branchDb = createBranchDb(d1);

  const auditInserts = [];
  for (const row of paidRows) {
    auditInserts.push(
      branchDb.insert(auditLog).values({
        at,
        actor_id: null,
        actor_name: 'system',
        actor_role: 'system',
        action: 'reconcile.mismatch',
        entity: 'student',
        entity_id: row.id,
        student_id: row.id,
        summary: `Paid cache mismatch for ${row.code}: cached ${row.paid_paise}, ledger ${row.ledger_paid}`,
        before_json: JSON.stringify({ paid_paise: row.paid_paise }),
        after_json: JSON.stringify({ paid_paise: row.ledger_paid }),
        client: null,
      }),
    );
  }

  for (const row of classRows) {
    auditInserts.push(
      branchDb.insert(auditLog).values({
        at,
        actor_id: null,
        actor_name: 'system',
        actor_role: 'system',
        action: 'reconcile.mismatch',
        entity: 'student',
        entity_id: row.id,
        student_id: row.id,
        summary:
          row.completed_classes !== row.ledger_classes
            ? `Classes cache mismatch for ${row.code}: cached ${row.completed_classes}, ledger ${row.ledger_classes}`
            : `Ground classes cache mismatch for ${row.code}: cached ${row.ground_completed}, ledger ${row.ledger_ground}`,
        before_json: JSON.stringify({
          completed_classes: row.completed_classes,
          ground_completed: row.ground_completed,
        }),
        after_json: JSON.stringify({
          completed_classes: row.ledger_classes,
          ground_completed: row.ledger_ground,
        }),
        client: null,
      }),
    );
  }

  if (auditInserts.length === 0) {
    auditInserts.push(
      branchDb.insert(auditLog).values({
        at,
        actor_id: null,
        actor_name: 'system',
        actor_role: 'system',
        action: 'reconcile.ok',
        entity: 'system',
        entity_id: null,
        student_id: null,
        summary: 'Nightly reconcile check passed with 0 mismatches',
        before_json: null,
        after_json: null,
        client: null,
      }),
    );
  }

  await branchDb.batch(auditInserts as [(typeof auditInserts)[0], ...(typeof auditInserts)[number][]]);

  return {
    branch_slug: branchSlug,
    paid_mismatches: paidRows.length,
    class_mismatches: classRows.length,
    deleted_idempotency_keys: Number(deletedKeysRes.meta?.changes ?? 0),
  };
}

/**
 * Runs daily clean-up and cache reconciliation across central & every active branch (`P6-T07`).
 */
export async function runDailyReconcileAndCleanup(
  env: Env,
  currentNow: Date = now(),
): Promise<ReconcileRunSummary> {
  const centralDb = createCentralDb(env.DB_CENTRAL);
  const activeBranches = await centralDb.select().from(branches).where(eq(branches.active, 1));
  const centralCounts = await runCentralDailyCleanup(env, currentNow);

  const branchResults: ReconcileBranchResult[] = [];
  for (const branch of activeBranches) {
    const d1 = openBranchD1ByBinding(env, branch.db_binding);
    if (!d1) continue;
    branchResults.push(await runBranchDailyReconcile(d1, branch.slug, currentNow));
  }

  return {
    ran_at: currentNow.toISOString(),
    day_ist: todayIST(currentNow),
    ...centralCounts,
    branches: branchResults,
  };
}

/**
 * Records the daily reconcile completion date in `system_kv` so repeated cron triggers
 * inside the 03:00-03:04 IST window only run the daily step once per IST day.
 */
export async function runDailyStepIfDue(env: Env, currentNow: Date): Promise<boolean> {
  const today = todayIST(currentNow);
  const centralDb = createCentralDb(env.DB_CENTRAL);
  const existing = await centralDb
    .select({ value: systemKv.value })
    .from(systemKv)
    .where(eq(systemKv.key, 'reconcile.last_day'))
    .limit(1);

  if (existing[0]?.value === today) {
    return false;
  }

  await runDailyReconcileAndCleanup(env, currentNow);
  await env.DB_CENTRAL
    .prepare(
      `INSERT INTO system_kv (key, value, updated_at)
       VALUES ('reconcile.last_day', ?1, ?2)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    )
    .bind(today, currentNow.toISOString())
    .run();
  return true;
}

export { idempotencyKeys, sessions, desktopHandoffs, waSendCounts };
