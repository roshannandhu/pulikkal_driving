import type { ClientKind, DeleteStudentRequest, User } from '@pulikkal/shared/types';
import { AppError } from '../../lib/errors';
import { nowISO } from '../../lib/time';
import { receiptFileKey } from '../../wa/receipt-file';

interface StudentForDeleteRow {
  id: number;
  code: string;
  name: string;
  category: string;
  total_fee_paise: number;
  paid_paise: number;
}

interface DeleteAuditCountsRow {
  payments_count: number;
  refunds_count: number;
  class_entries_count: number;
}

/**
 * Deletes one student and all owned ledger/schedule/message rows in a single batch (EP-STU-22, D-120).
 * Keeps audit_log (with student_id preserved and no PII) and cash_handovers (amount_paise untouched).
 */
export async function deleteBranchStudent(
  d1: D1Database,
  actor: User,
  client: ClientKind | null,
  studentId: number,
  req: DeleteStudentRequest,
  files: R2Bucket | null = null,
): Promise<void> {
  const existing = await d1
    .prepare(
      `SELECT id, code, name, category, total_fee_paise, paid_paise
         FROM students
        WHERE id = ?1
        LIMIT 1`,
    )
    .bind(studentId)
    .first<StudentForDeleteRow>();

  if (!existing) {
    throw new AppError('NOT_FOUND', { entity: 'students' });
  }

  if (req.code.trim().toLowerCase() !== existing.code.toLowerCase()) {
    throw new AppError('VALIDATION', { fields: { code: 'The code does not match.' } });
  }

  const unhanded = await d1
    .prepare(
      `SELECT 1 AS has_cash
         FROM payments p
        WHERE p.student_id = ?1
          AND p.kind = 'payment'
          AND p.method = 'cash'
          AND p.collected_by_staff_id IS NOT NULL
          AND p.voided_at IS NULL
          AND NOT EXISTS (SELECT 1 FROM cash_handover_items chi WHERE chi.payment_id = p.id)
        LIMIT 1`,
    )
    .bind(studentId)
    .first<{ has_cash: number }>();

  if (unhanded) {
    throw new AppError('CASH_NOT_HANDED_OVER');
  }

  // D-133: the instructor holds this student's money until the office decides the request.
  const waiting = await d1
    .prepare(`SELECT 1 AS waiting FROM pending_collections WHERE student_id = ?1 AND status = 'pending' LIMIT 1`)
    .bind(studentId)
    .first<{ waiting: number }>();
  if (waiting) {
    throw new AppError('COLLECTION_PENDING');
  }

  const counts = await d1
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM payments WHERE student_id = ?1 AND kind = 'payment') AS payments_count,
         (SELECT COUNT(*) FROM payments WHERE student_id = ?1 AND kind = 'refund') AS refunds_count,
         (SELECT COUNT(*) FROM class_log WHERE student_id = ?1) AS class_entries_count`,
    )
    .bind(studentId)
    .first<DeleteAuditCountsRow>();

  // D-138: the receipt files for WhatsApp go after the batch; their payment uids are read now.
  const receiptUids = (
    await d1
      .prepare(`SELECT uid FROM payments WHERE student_id = ?1 AND kind = 'payment'`)
      .bind(studentId)
      .all<{ uid: string }>()
  ).results.map((r) => r.uid);

  const at = nowISO();
  const reason = req.reason.trim();
  const summary = `Deleted ${existing.name} (${existing.code}): ${reason}`;
  const beforeJson = JSON.stringify({
    code: existing.code,
    name: existing.name,
    category: existing.category,
    total_fee_paise: existing.total_fee_paise,
    paid_paise: existing.paid_paise,
    payments: Number(counts?.payments_count ?? 0),
    refunds: Number(counts?.refunds_count ?? 0),
    class_entries: Number(counts?.class_entries_count ?? 0),
  });
  const afterJson = JSON.stringify({ reason });

  let results: D1Result[];
  try {
    results = await d1.batch([
      d1
        .prepare(
          `UPDATE students
              SET deleting = 1
            WHERE id = ?1
              AND NOT EXISTS (
                SELECT 1 FROM payments p
                 WHERE p.student_id = ?1
                   AND p.kind = 'payment'
                   AND p.method = 'cash'
                   AND p.collected_by_staff_id IS NOT NULL
                   AND p.voided_at IS NULL
                   AND NOT EXISTS (SELECT 1 FROM cash_handover_items chi WHERE chi.payment_id = p.id)
              )
              AND NOT EXISTS (
                SELECT 1 FROM pending_collections c WHERE c.student_id = ?1 AND c.status = 'pending'
              )`,
        )
        .bind(studentId),
      d1
        .prepare(
          `DELETE FROM cash_handover_items
            WHERE payment_id IN (SELECT id FROM payments WHERE student_id = ?1)`,
        )
        .bind(studentId),
      // D-133: the decided requests point at payments, so they go first; a waiting one blocked the delete.
      d1.prepare(`DELETE FROM pending_collections WHERE student_id = ?1`).bind(studentId),
      d1.prepare(`DELETE FROM payments WHERE student_id = ?1`).bind(studentId),
      d1.prepare(`DELETE FROM class_log WHERE student_id = ?1`).bind(studentId),
      d1.prepare(`DELETE FROM group_members WHERE student_id = ?1`).bind(studentId),
      d1.prepare(`DELETE FROM safety_class_attendance WHERE student_id = ?1`).bind(studentId),
      d1.prepare(`DELETE FROM wa_outbox WHERE student_id = ?1`).bind(studentId),
      // 7a D-136: the approved waiting row the student came from (it points at the student).
      d1.prepare(`DELETE FROM pending_students WHERE student_id = ?1`).bind(studentId),
      d1.prepare(`DELETE FROM students WHERE id = ?1 AND deleting = 1`).bind(studentId),
      d1
        .prepare(
          `INSERT INTO audit_log (
             at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
             summary, before_json, after_json, client
           )
           SELECT ?1, ?2, ?3, ?4, 'student.delete', 'students', ?5, ?5, ?6, ?7, ?8, ?9
            WHERE changes() = 1`,
        )
        .bind(
          at,
          actor.id,
          actor.name,
          actor.role,
          studentId,
          summary,
          beforeJson,
          afterJson,
          client,
        ),
    ]);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // `deleting` stayed 0 because cash or a request appeared between the check and the batch: the
    // trigger that refused its delete says which block it was (docs/03 section 3.3, note 2).
    if (/\bCOLLECTION_IMMUTABLE\b/.test(msg)) {
      throw new AppError('COLLECTION_PENDING');
    }
    if (/\b(?:PAYMENT_IMMUTABLE|HANDOVER_IMMUTABLE)\b/.test(msg)) {
      throw new AppError('CASH_NOT_HANDED_OVER');
    }
    throw err;
  }

  if ((results[9]?.meta?.changes ?? 0) === 0) {
    throw new AppError('NOT_FOUND', { entity: 'students' });
  }

  // docs/03 §3.3 note 5: a failure here is logged and the delete stands.
  if (files && receiptUids.length > 0) {
    try {
      await files.delete(receiptUids.map(receiptFileKey));
    } catch (err) {
      console.error(
        `[student.delete] receipt files of student ${studentId} not removed: ${err instanceof Error ? err.name : 'Error'}`,
      );
    }
  }
}
