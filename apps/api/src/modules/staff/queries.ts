import { and, asc, eq, sql } from 'drizzle-orm';
import { staff, students } from '../../db/branch.schema';
import { users } from '../../db/central.schema';
import type { BranchDb, CentralDb } from '../../db/client';

export type StaffDbRow = typeof staff.$inferSelect;

export async function listStaffWithAssignedCounts(
  db: BranchDb,
  filters: { active?: number; isInstructor?: number },
): Promise<Array<{ row: StaffDbRow; students_assigned: number }>> {
  const conditions = [];
  if (filters.active !== undefined) {
    conditions.push(eq(staff.active, filters.active));
  }
  if (filters.isInstructor !== undefined) {
    conditions.push(eq(staff.is_instructor, filters.isInstructor));
  }

  const rows = await db
    .select()
    .from(staff)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(staff.id));

  const counts = await db
    .select({
      instructor_staff_id: students.instructor_staff_id,
      count: sql<number>`COUNT(*)`,
    })
    .from(students)
    .where(eq(students.status, 'active'))
    .groupBy(students.instructor_staff_id);

  const countMap = new Map<number, number>();
  for (const c of counts) {
    if (c.instructor_staff_id !== null) {
      countMap.set(c.instructor_staff_id, Number(c.count));
    }
  }

  return rows.map((row) => ({
    row,
    students_assigned: countMap.get(row.id) ?? 0,
  }));
}

export async function findStaffById(db: BranchDb, id: number): Promise<StaffDbRow | null> {
  const rows = await db.select().from(staff).where(eq(staff.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function findCentralUserLogin(centralDb: CentralDb, userId: number) {
  const rows = await centralDb
    .select({
      email: users.email,
      role: users.role,
      active: users.active,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return rows[0] ?? null;
}

export async function listAllStaffForSalaryOverview(
  d1: D1Database,
  month: string,
): Promise<StaffDbRow[]> {
  const res = await d1
    .prepare(
      `SELECT DISTINCT s.*
         FROM staff s
         LEFT JOIN transactions t
           ON t.staff_id = s.id
          AND t.salary_month = ?1
          AND t.voided_at IS NULL
        WHERE s.active = 1 OR t.id IS NOT NULL
        ORDER BY s.name COLLATE NOCASE ASC, s.id ASC`,
    )
    .bind(month)
    .all<StaffDbRow>();
  return res.results ?? [];
}
