import { cleanIndianPhone } from '@pulikkal/shared/phone';
import { categoryHasClasses } from '@pulikkal/shared/student-rules';
import type { StudentCategory, StudentsQuery } from '@pulikkal/shared/types';
import {
  and,
  asc,
  desc,
  eq,
  exists,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  ne,
  notExists,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import {
  auditLog,
  groupMembers,
  groups,
  safetyClassAttendance,
  safetyClasses,
  staff,
  students,
} from '../../db/branch.schema';
import type { BranchDb } from '../../db/client';
import type { StudentJoinedRow } from './mappers';

const PAST_SQL = sql`(
  (${students.category} IN ('learning_licence', 'licence_only') AND ${students.stage} = 'licence_issued')
  OR (${students.category} = 'learning' AND ${students.total_classes} > 0 AND ${students.completed_classes} >= ${students.total_classes})
)`;

const NOT_PAST_SQL = sql`NOT ${PAST_SQL}`;

function safetyStateSubquery() {
  return sql<'attended' | 'invited' | 'none'>`CASE
    WHEN EXISTS (
      SELECT 1 FROM ${safetyClassAttendance} sca
      INNER JOIN ${safetyClasses} sc ON sc.id = sca.safety_class_id
      WHERE sca.student_id = ${students.id}
        AND sca.status = 'present'
        AND sc.status != 'cancelled'
    ) THEN 'attended'
    WHEN EXISTS (
      SELECT 1 FROM ${safetyClassAttendance} sca
      INNER JOIN ${safetyClasses} sc ON sc.id = sca.safety_class_id
      WHERE sca.student_id = ${students.id}
        AND sca.status = 'invited'
        AND sc.status != 'cancelled'
    ) THEN 'invited'
    ELSE 'none'
  END`;
}

function safetyDateSubquery() {
  return sql<string | null>`COALESCE(
    (
      SELECT sc.class_date
      FROM ${safetyClassAttendance} sca
      INNER JOIN ${safetyClasses} sc ON sc.id = sca.safety_class_id
      WHERE sca.student_id = ${students.id}
        AND sca.status = 'present'
        AND sc.status != 'cancelled'
      ORDER BY sc.class_date DESC
      LIMIT 1
    ),
    (
      SELECT sc.class_date
      FROM ${safetyClassAttendance} sca
      INNER JOIN ${safetyClasses} sc ON sc.id = sca.safety_class_id
      WHERE sca.student_id = ${students.id}
        AND sca.status = 'invited'
        AND sc.status != 'cancelled'
      ORDER BY sc.class_date DESC
      LIMIT 1
    )
  )`;
}

function baseStudentSelect() {
  return {
    id: students.id,
    uid: students.uid,
    code: students.code,
    category: students.category,
    name: students.name,
    whatsapp: students.whatsapp,
    alt_phone: students.alt_phone,
    gender: students.gender,
    dob: students.dob,
    address: students.address,
    licence_class: students.licence_class,
    licence_app_no: students.licence_app_no,
    stage: students.stage,
    enrol_date: students.enrol_date,
    learners_test_date: students.learners_test_date,
    learners_passed_on: students.learners_passed_on,
    test_date: students.test_date,
    licence_no: students.licence_no,
    licence_issued_on: students.licence_issued_on,
    instructor_staff_id: students.instructor_staff_id,
    total_fee_paise: students.total_fee_paise,
    discount_paise: students.discount_paise,
    discount_reason: students.discount_reason,
    paid_paise: students.paid_paise,
    total_classes: students.total_classes,
    hours_per_class: students.hours_per_class,
    completed_classes: students.completed_classes,
    wa_blocked: students.wa_blocked,
    wa_invalid: students.wa_invalid,
    notes: students.notes,
    status: students.status,
    archived_at: students.archived_at,
    archived_reason: students.archived_reason,
    created_at: students.created_at,
    created_by_name: students.created_by_name,
    instructor_name: staff.name,
    group_id: sql<number | null>`CASE WHEN ${groups.archived} = 0 THEN ${groups.id} ELSE NULL END`,
    group_name: sql<string | null>`CASE WHEN ${groups.archived} = 0 THEN ${groups.name} ELSE NULL END`,
    // BR-GRP-17, D-129: what the chip and the "Wrong group" mark are derived from (staff rows only).
    group_gender: groups.gender,
    gm_wa_added_at: groupMembers.wa_added_at,
    gm_add_queued_at: groupMembers.add_queued_at,
    gm_invite_sent_at: groupMembers.invite_sent_at,
    safety_state: safetyStateSubquery(),
    safety_date: safetyDateSubquery(),
    // BR-FEE-15, D-133: what waits for approval for this student (shown to the instructor as one total).
    pending_collection_paise: sql<number>`COALESCE((
      SELECT SUM(pc.amount_paise) FROM pending_collections pc
       WHERE pc.student_id = ${students.id} AND pc.status = 'pending'
    ), 0)`,
  };
}

function escapeLike(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');
}

function buildSearchCondition(rawQ: string): SQL | undefined {
  const needle = rawQ.trim().toLowerCase();
  if (!needle) return undefined;
  const pattern = `%${escapeLike(needle)}%`;
  const digits = needle.replace(/\D/g, '');
  const parts: SQL[] = [
    sql`LOWER(${students.name}) LIKE ${pattern} ESCAPE '\\'`,
    sql`LOWER(${students.code}) LIKE ${pattern} ESCAPE '\\'`,
    sql`LOWER(COALESCE(${students.licence_app_no}, '')) LIKE ${pattern} ESCAPE '\\'`,
    sql`LOWER(COALESCE(${students.licence_no}, '')) LIKE ${pattern} ESCAPE '\\'`,
  ];
  if (!/[a-z]/i.test(needle) && digits.length >= 2) {
    const cleaned = cleanIndianPhone(needle);
    const phoneDigits = cleaned.length >= 2 ? cleaned : digits;
    const phonePattern = `%${escapeLike(phoneDigits)}%`;
    parts.push(sql`${students.whatsapp} LIKE ${phonePattern} ESCAPE '\\'`);
  }
  return or(...parts);
}

export async function findStudentJoinedById(
  db: BranchDb,
  id: number,
): Promise<StudentJoinedRow | null> {
  const rows = await db
    .select(baseStudentSelect())
    .from(students)
    .leftJoin(staff, eq(students.instructor_staff_id, staff.id))
    .leftJoin(groupMembers, eq(groupMembers.student_id, students.id))
    .leftJoin(groups, eq(groups.id, groupMembers.group_id))
    .where(eq(students.id, id))
    .limit(1);

  return rows[0] ?? null;
}

export async function findStudentRawById(db: BranchDb, id: number) {
  const rows = await db.select().from(students).where(eq(students.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function findStudentsRawByIds(db: BranchDb, ids: number[]) {
  if (ids.length === 0) return [];
  return db.select().from(students).where(inArray(students.id, ids));
}

export async function findActiveDuplicatePhones(
  db: BranchDb,
  phone: string,
  excludeId?: number,
): Promise<{ code: string; name: string; category: StudentCategory }[]> {
  const conds: SQL[] = [eq(students.whatsapp, phone), eq(students.status, 'active')];
  if (excludeId !== undefined) {
    conds.push(ne(students.id, excludeId));
  }
  const rows = await db
    .select({
      code: students.code,
      name: students.name,
      category: students.category,
    })
    .from(students)
    .where(and(...conds))
    .orderBy(asc(students.id));

  return rows.map((r) => ({
    code: r.code,
    name: r.name,
    category: r.category as StudentCategory,
  }));
}

export async function findInstructorStaffById(db: BranchDb, staffId: number) {
  const rows = await db
    .select({
      id: staff.id,
      name: staff.name,
      is_instructor: staff.is_instructor,
      active: staff.active,
    })
    .from(staff)
    .where(eq(staff.id, staffId))
    .limit(1);
  return rows[0] ?? null;
}

export async function listActiveInstructorsMap(db: BranchDb): Promise<Map<string, number>> {
  const rows = await db
    .select({ id: staff.id, name: staff.name })
    .from(staff)
    .where(and(eq(staff.is_instructor, 1), eq(staff.active, 1)));
  const map = new Map<string, number>();
  for (const r of rows) {
    map.set(r.name.trim().toLowerCase(), r.id);
  }
  return map;
}

export async function searchStudents(
  db: BranchDb,
  q: string,
  instructorStaffId: number | null,
): Promise<StudentJoinedRow[]> {
  const conds: SQL[] = [];
  const searchCond = buildSearchCondition(q);
  if (searchCond) conds.push(searchCond);

  if (instructorStaffId !== null) {
    // BR-STU-13: own active students who take classes and are not past students.
    conds.push(eq(students.status, 'active'));
    conds.push(eq(students.instructor_staff_id, instructorStaffId));
    conds.push(inArray(students.category, ['learning_licence', 'learning']));
    conds.push(NOT_PAST_SQL);
  }

  return db
    .select(baseStudentSelect())
    .from(students)
    .leftJoin(staff, eq(students.instructor_staff_id, staff.id))
    .leftJoin(groupMembers, eq(groupMembers.student_id, students.id))
    .leftJoin(groups, eq(groups.id, groupMembers.group_id))
    .where(conds.length > 0 ? and(...conds) : undefined)
    .orderBy(asc(students.id))
    .limit(8);
}

export async function listInstructorStudents(
  db: BranchDb,
  instructorStaffId: number,
  q: string | undefined,
  limit: number,
  offset: number,
): Promise<{ rows: StudentJoinedRow[]; hasMore: boolean }> {
  const conds: SQL[] = [
    eq(students.status, 'active'),
    eq(students.instructor_staff_id, instructorStaffId),
    inArray(students.category, ['learning_licence', 'learning']),
    NOT_PAST_SQL,
  ];
  if (q) {
    const searchCond = buildSearchCondition(q);
    if (searchCond) conds.push(searchCond);
  }

  const rows = await db
    .select(baseStudentSelect())
    .from(students)
    .leftJoin(staff, eq(students.instructor_staff_id, staff.id))
    .leftJoin(groupMembers, eq(groupMembers.student_id, students.id))
    .leftJoin(groups, eq(groups.id, groupMembers.group_id))
    .where(and(...conds))
    .orderBy(asc(students.name), asc(students.id))
    .limit(limit + 1)
    .offset(offset);

  const hasMore = rows.length > limit;
  return {
    rows: hasMore ? rows.slice(0, limit) : rows,
    hasMore,
  };
}

export async function listStaffStudents(
  db: BranchDb,
  query: StudentsQuery,
  limit: number,
  offset: number,
): Promise<{ rows: StudentJoinedRow[]; hasMore: boolean }> {
  const conds: SQL[] = [];

  const statusFilter = query.status ?? 'active';
  if (statusFilter !== 'all') {
    conds.push(eq(students.status, statusFilter));
  }

  const pastFilter = query.past ?? 'no';
  if (pastFilter === 'no') {
    conds.push(NOT_PAST_SQL);
  } else if (pastFilter === 'yes') {
    conds.push(PAST_SQL);
  }

  if (query.category) conds.push(eq(students.category, query.category));
  if (query.licence_class) conds.push(eq(students.licence_class, query.licence_class));
  if (query.gender) conds.push(eq(students.gender, query.gender));
  if (query.enrol_from) conds.push(gte(students.enrol_date, query.enrol_from));
  if (query.enrol_to) conds.push(lte(students.enrol_date, query.enrol_to));
  if (query.licence_from) {
    conds.push(isNotNull(students.licence_issued_on));
    conds.push(gte(students.licence_issued_on, query.licence_from));
  }
  if (query.licence_to) {
    conds.push(isNotNull(students.licence_issued_on));
    conds.push(lte(students.licence_issued_on, query.licence_to));
  }
  if (query.q) {
    const searchCond = buildSearchCondition(query.q);
    if (searchCond) conds.push(searchCond);
  }
  if (query.stage) conds.push(eq(students.stage, query.stage));

  if (query.instructor_id === 'none') {
    conds.push(isNull(students.instructor_staff_id));
  } else if (query.instructor_id) {
    conds.push(eq(students.instructor_staff_id, Number(query.instructor_id)));
  }

  if (query.payment === 'due') {
    conds.push(sql`${students.total_fee_paise} > ${students.paid_paise}`);
  } else if (query.payment === 'paid') {
    conds.push(gt(students.total_fee_paise, 0));
    conds.push(sql`${students.paid_paise} >= ${students.total_fee_paise}`);
  } else if (query.payment === 'pending') {
    conds.push(gt(students.total_fee_paise, 0));
    conds.push(eq(students.paid_paise, 0));
  } else if (query.payment === 'partial') {
    conds.push(gt(students.total_fee_paise, 0));
    conds.push(gt(students.paid_paise, 0));
    conds.push(sql`${students.paid_paise} < ${students.total_fee_paise}`);
  }

  if (query.group_id === 'none') {
    conds.push(
      notExists(
        db
          .select({ one: sql`1` })
          .from(groupMembers)
          .innerJoin(groups, eq(groups.id, groupMembers.group_id))
          .where(and(eq(groupMembers.student_id, students.id), eq(groups.archived, 0))),
      ),
    );
  } else if (query.group_id) {
    const gid = Number(query.group_id);
    conds.push(
      exists(
        db
          .select({ one: sql`1` })
          .from(groupMembers)
          .innerJoin(groups, eq(groups.id, groupMembers.group_id))
          .where(
            and(
              eq(groupMembers.student_id, students.id),
              eq(groupMembers.group_id, gid),
              eq(groups.archived, 0),
            ),
          ),
      ),
    );
  }

  if (query.learners === 'passed') {
    conds.push(isNotNull(students.learners_passed_on));
  } else if (query.learners === 'pending') {
    conds.push(isNull(students.learners_passed_on));
  }

  if (query.safety === 'attended') {
    conds.push(
      exists(
        db
          .select({ one: sql`1` })
          .from(safetyClassAttendance)
          .innerJoin(safetyClasses, eq(safetyClasses.id, safetyClassAttendance.safety_class_id))
          .where(
            and(
              eq(safetyClassAttendance.student_id, students.id),
              eq(safetyClassAttendance.status, 'present'),
              ne(safetyClasses.status, 'cancelled'),
            ),
          ),
      ),
    );
  } else if (query.safety === 'pending') {
    conds.push(
      notExists(
        db
          .select({ one: sql`1` })
          .from(safetyClassAttendance)
          .innerJoin(safetyClasses, eq(safetyClasses.id, safetyClassAttendance.safety_class_id))
          .where(
            and(
              eq(safetyClassAttendance.student_id, students.id),
              eq(safetyClassAttendance.status, 'present'),
              ne(safetyClasses.status, 'cancelled'),
            ),
          ),
      ),
    );
  }

  if (query.test_from) {
    conds.push(isNotNull(students.test_date));
    conds.push(gte(students.test_date, query.test_from));
  }
  if (query.test_to) {
    conds.push(isNotNull(students.test_date));
    conds.push(lte(students.test_date, query.test_to));
  }

  if (query.wa === 'invalid') conds.push(eq(students.wa_invalid, 1));
  if (query.wa === 'blocked') conds.push(eq(students.wa_blocked, 1));

  const sortKey = query.sort ?? 'recent';
  const orderBy = (() => {
    switch (sortKey) {
      case 'name':
        return [sql`${students.name} COLLATE NOCASE ASC`, asc(students.id)];
      case 'balance':
        return [sql`(${students.total_fee_paise} - ${students.paid_paise}) DESC`, asc(students.id)];
      case 'licence_date':
        return [
          sql`CASE WHEN ${students.licence_issued_on} IS NULL THEN 1 ELSE 0 END ASC`,
          desc(students.licence_issued_on),
          asc(students.name),
          asc(students.id),
        ];
      case 'test_date':
        return [
          sql`CASE WHEN ${students.test_date} IS NULL THEN 1 ELSE 0 END ASC`,
          asc(students.test_date),
          asc(students.id),
        ];
      default:
        return [desc(students.id)];
    }
  })();

  const rows = await db
    .select(baseStudentSelect())
    .from(students)
    .leftJoin(staff, eq(students.instructor_staff_id, staff.id))
    .leftJoin(groupMembers, eq(groupMembers.student_id, students.id))
    .leftJoin(groups, eq(groups.id, groupMembers.group_id))
    .where(conds.length > 0 ? and(...conds) : undefined)
    .orderBy(...orderBy)
    .limit(limit + 1)
    .offset(offset);

  const hasMore = rows.length > limit;
  return {
    rows: hasMore ? rows.slice(0, limit) : rows,
    hasMore,
  };
}

export async function listStudentHistory(
  db: BranchDb,
  studentId: number,
  limit: number,
  cursorId: number | null,
) {
  const conds: SQL[] = [eq(auditLog.student_id, studentId)];
  if (cursorId !== null) {
    conds.push(lt(auditLog.id, cursorId));
  }
  const rows = await db
    .select()
    .from(auditLog)
    .where(and(...conds))
    .orderBy(desc(auditLog.id))
    .limit(limit + 1);
  const hasMore = rows.length > limit;
  return {
    rows: hasMore ? rows.slice(0, limit) : rows,
    hasMore,
  };
}

export async function listPastFolders(db: BranchDb) {
  const rows = await db
    .select({
      instructor_staff_id: students.instructor_staff_id,
      instructor_name: staff.name,
      count: sql<number>`COUNT(*)`,
    })
    .from(students)
    .leftJoin(staff, eq(students.instructor_staff_id, staff.id))
    .where(and(eq(students.status, 'active'), PAST_SQL))
    .groupBy(students.instructor_staff_id, staff.name)
    .orderBy(
      sql`CASE WHEN ${students.instructor_staff_id} IS NULL THEN 1 ELSE 0 END ASC`,
      asc(staff.name),
    );

  return rows;
}

export async function listActiveStudentsPhones(db: BranchDb): Promise<Set<string>> {
  const rows = await db
    .select({ whatsapp: students.whatsapp })
    .from(students)
    .where(eq(students.status, 'active'));
  return new Set(rows.map((r) => r.whatsapp));
}

export async function listImportedRowNumbers(db: BranchDb, importUid: string): Promise<Set<number>> {
  const rows = await db
    .select({ import_row: students.import_row })
    .from(students)
    .where(and(eq(students.import_uid, importUid), isNotNull(students.import_row)));
  const set = new Set<number>();
  for (const r of rows) {
    if (r.import_row !== null) set.add(r.import_row);
  }
  return set;
}

export function extraClassFeeForCategory(
  licenceClasses: readonly { code: string; extra_class_fee_paise: number }[],
  licenceClassCode: string,
  category: StudentCategory,
): number {
  if (!categoryHasClasses(category)) return 0;
  return licenceClasses.find((c) => c.code === licenceClassCode)?.extra_class_fee_paise ?? 0;
}
