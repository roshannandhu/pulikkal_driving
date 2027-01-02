import type { ClassEntry, ClassEntryKind, ClassType } from '@pulikkal/shared/types';
import { eq } from 'drizzle-orm';
import { staff } from '../../db/branch.schema';
import type { BranchDb } from '../../db/client';

interface RawClassLogJoined {
  id: number;
  uid: string;
  kind: string;
  class_type: string;
  delta: number;
  class_date: string;
  instructor_staff_id: number | null;
  instructor_name: string | null;
  note: string | null;
  created_at: string;
  created_by_name: string;
  count_after: number;
}

export function mapClassEntryRow(row: RawClassLogJoined): ClassEntry {
  return {
    id: row.id,
    kind: row.kind as ClassEntryKind,
    class_type: row.class_type === 'ground' ? 'ground' : 'road',
    delta: row.delta,
    class_date: row.class_date,
    instructor:
      row.instructor_staff_id !== null && row.instructor_name !== null
        ? { id: row.instructor_staff_id, name: row.instructor_name }
        : null,
    note: row.note,
    created_at: row.created_at,
    created_by_name: row.created_by_name,
    count_after: Math.max(0, Number(row.count_after)),
  };
}

export async function listStudentClassEntries(
  d1: D1Database,
  studentId: number,
): Promise<ClassEntry[]> {
  const res = await d1
    .prepare(
      `SELECT c.id, c.uid, c.kind, c.class_type, c.delta, c.class_date,
              c.instructor_staff_id, s.name AS instructor_name,
              c.note, c.created_at, c.created_by_name,
              SUM(c.delta) OVER (ORDER BY c.id ASC ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS count_after
         FROM class_log c
         LEFT JOIN staff s ON s.id = c.instructor_staff_id
        WHERE c.student_id = ?1
        ORDER BY c.id DESC`,
    )
    .bind(studentId)
    .all<RawClassLogJoined>();

  return (res.results ?? []).map(mapClassEntryRow);
}

export async function findClassEntryByUid(
  d1: D1Database,
  entryUid: string,
): Promise<ClassEntry | null> {
  const row = await d1
    .prepare(
      `SELECT c.id, c.uid, c.kind, c.class_type, c.delta, c.class_date,
              c.instructor_staff_id, s.name AS instructor_name,
              c.note, c.created_at, c.created_by_name,
              (SELECT SUM(c2.delta) FROM class_log c2 WHERE c2.student_id = c.student_id AND c2.id <= c.id) AS count_after
         FROM class_log c
         LEFT JOIN staff s ON s.id = c.instructor_staff_id
        WHERE c.uid = ?1
        LIMIT 1`,
    )
    .bind(entryUid)
    .first<RawClassLogJoined>();

  return row ? mapClassEntryRow(row) : null;
}

/** BR-CLS-07 (D-147): a second class of the same kind on one day; a road and a ground class do not ask. */
export async function hasCompletedClassOnDate(
  d1: D1Database,
  studentId: number,
  classDate: string,
  classType: ClassType,
): Promise<boolean> {
  const row = await d1
    .prepare(
      `SELECT 1 AS found
         FROM class_log
        WHERE student_id = ?1 AND class_date = ?2 AND kind = 'class' AND class_type = ?3
        LIMIT 1`,
    )
    .bind(studentId, classDate, classType)
    .first<{ found: number }>();
  return row?.found === 1;
}

export async function findStaffPermissionRow(db: BranchDb, staffId: number) {
  const rows = await db
    .select({
      id: staff.id,
      name: staff.name,
      active: staff.active,
      is_instructor: staff.is_instructor,
      can_collect_fees: staff.can_collect_fees,
      can_add_extra_classes: staff.can_add_extra_classes,
      can_add_learning_licence: staff.can_add_learning_licence,
      can_add_learning: staff.can_add_learning,
      can_add_licence_only: staff.can_add_licence_only,
    })
    .from(staff)
    .where(eq(staff.id, staffId))
    .limit(1);
  return rows[0] ?? null;
}
