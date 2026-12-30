import { cleanIndianPhone, isValidIndianPhone } from '@pulikkal/shared/phone';
import type {
  ClientKind,
  CreateStaffRequest,
  StaffQuery,
  UpdateStaffRequest,
  User,
} from '@pulikkal/shared/types';
import { eq, sql } from 'drizzle-orm';
import { staff } from '../../db/branch.schema';
import { createCentralDb, type BranchDb } from '../../db/client';
import type { Env } from '../../env';
import { insertBranchAuditQuery } from '../../lib/audit';
import { AppError } from '../../lib/errors';
import { uid } from '../../lib/ids';
import { nowISO } from '../../lib/time';
import { buildInstructorPermissions, toPublicStaff, toStaffLoginInfo } from './mappers';
import { findCentralUserLogin, findStaffById, listStaffRows } from './queries';

function parseBoolFilter(raw: '0' | '1' | 'true' | 'false' | undefined): number | undefined {
  if (raw === undefined) return undefined;
  return raw === '1' || raw === 'true' ? 1 : 0;
}

function normalizeAndValidatePhone(raw: string): string {
  const cleaned = cleanIndianPhone(raw);
  if (!isValidIndianPhone(cleaned)) {
    throw new AppError('VALIDATION', {
      fields: { phone: 'Enter a valid 10-digit Indian mobile number.' },
    });
  }
  return cleaned;
}

export async function listStaff(db: BranchDb, query: StaffQuery) {
  const rows = await listStaffRows(db, {
    active: parseBoolFilter(query.active),
    isInstructor: parseBoolFilter(query.instructors),
  });
  return { items: rows.map(toPublicStaff) };
}

export async function createStaff(
  db: BranchDb,
  actor: User,
  client: ClientKind | null,
  req: CreateStaffRequest,
) {
  const phone = normalizeAndValidatePhone(req.phone);
  const staffUid = uid();
  const at = nowISO();

  const [insertedRows] = await db.batch([
    db
      .insert(staff)
      .values({
        uid: staffUid,
        name: req.name,
        phone,
        designation: req.designation,
        is_instructor: req.is_instructor ? 1 : 0,
        // BR-STU-18 (D-136): a new instructor may take fees and add the three types; extra classes stay off.
        can_collect_fees: req.is_instructor ? 1 : 0,
        can_add_extra_classes: 0,
        can_add_learning_licence: req.is_instructor ? 1 : 0,
        can_add_learning: req.is_instructor ? 1 : 0,
        can_add_licence_only: req.is_instructor ? 1 : 0,
        monthly_salary_paise: req.monthly_salary_paise,
        join_date: req.join_date ?? null,
        address: req.address ?? null,
        notes: req.notes ?? null,
        user_id: null,
        active: 1,
        created_at: at,
        created_by: actor.id,
        created_by_name: actor.name,
      })
      .returning(),
    insertBranchAuditQuery(db, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'staff.create',
      entity: 'staff',
      entityId: sql`(SELECT id FROM staff WHERE uid = ${staffUid})`,
      studentId: null,
      summary: `Added staff member ${req.name}`,
      before: null,
      after: {
        name: req.name,
        phone,
        designation: req.designation,
        is_instructor: req.is_instructor,
      },
      client,
      at,
    }),
  ]);

  return toPublicStaff(insertedRows[0]);
}

export async function getStaffDetail(db: BranchDb, env: Env, staffId: number) {
  const row = await findStaffById(db, staffId);
  if (!row) {
    throw new AppError('NOT_FOUND', { entity: 'staff' });
  }
  const loginRow =
    row.user_id !== null ? await findCentralUserLogin(createCentralDb(env.DB_CENTRAL), row.user_id) : null;
  return {
    staff: toPublicStaff(row),
    login: toStaffLoginInfo(loginRow),
  };
}

export async function updateStaff(
  db: BranchDb,
  actor: User,
  client: ClientKind | null,
  staffId: number,
  req: UpdateStaffRequest,
) {
  if (req.permissions !== undefined && actor.role !== 'super_admin') {
    throw new AppError('FORBIDDEN');
  }

  const existing = await findStaffById(db, staffId);
  if (!existing) {
    throw new AppError('NOT_FOUND', { entity: 'staff' });
  }

  const before: Record<string, unknown> = {};
  const after: Record<string, unknown> = {};

  const nextName = req.name ?? existing.name;
  const nextPhone = req.phone !== undefined ? normalizeAndValidatePhone(req.phone) : existing.phone;
  const nextDesignation = req.designation ?? existing.designation;
  const nextIsInstructor =
    req.is_instructor !== undefined ? (req.is_instructor ? 1 : 0) : existing.is_instructor;
  const nextSalary = req.monthly_salary_paise ?? existing.monthly_salary_paise;
  const nextJoinDate = req.join_date === undefined ? existing.join_date : req.join_date;
  const nextAddress = req.address === undefined ? existing.address : req.address;
  const nextNotes = req.notes === undefined ? existing.notes : req.notes;
  const nextActive = req.active !== undefined ? (req.active ? 1 : 0) : existing.active;

  if (nextName !== existing.name) {
    before.name = existing.name;
    after.name = nextName;
  }
  if (nextPhone !== existing.phone) {
    before.phone = existing.phone;
    after.phone = nextPhone;
  }
  if (nextDesignation !== existing.designation) {
    before.designation = existing.designation;
    after.designation = nextDesignation;
  }
  if (nextIsInstructor !== existing.is_instructor) {
    before.is_instructor = existing.is_instructor === 1;
    after.is_instructor = nextIsInstructor === 1;
  }
  if (nextSalary !== existing.monthly_salary_paise) {
    before.monthly_salary_paise = existing.monthly_salary_paise;
    after.monthly_salary_paise = nextSalary;
  }
  if (nextJoinDate !== existing.join_date) {
    before.join_date = existing.join_date;
    after.join_date = nextJoinDate;
  }
  if (nextAddress !== existing.address) {
    before.address = existing.address;
    after.address = nextAddress;
  }
  if (nextNotes !== existing.notes) {
    before.notes = existing.notes;
    after.notes = nextNotes;
  }
  if (nextActive !== existing.active) {
    before.active = existing.active === 1;
    after.active = nextActive === 1;
  }

  let nextCanCollect = existing.can_collect_fees;
  let nextCanExtra = existing.can_add_extra_classes;
  let nextCanAddLL = existing.can_add_learning_licence;
  let nextCanAddL = existing.can_add_learning;
  let nextCanAddLO = existing.can_add_licence_only;

  // BR-STU-18 (D-136): a staff member who becomes an instructor gets the default switches, unless the
  // request says what they may do.
  if (existing.is_instructor === 0 && nextIsInstructor === 1 && req.permissions === undefined) {
    nextCanCollect = 1;
    nextCanAddLL = 1;
    nextCanAddL = 1;
    nextCanAddLO = 1;
  }

  const permChanged = req.permissions !== undefined;
  const beforePerms = buildInstructorPermissions(existing);
  if (req.permissions !== undefined) {
    if (req.permissions.collect_fees !== undefined) {
      nextCanCollect = req.permissions.collect_fees ? 1 : 0;
    }
    if (req.permissions.add_extra_classes !== undefined) {
      nextCanExtra = req.permissions.add_extra_classes ? 1 : 0;
    }
    if (req.permissions.add_students !== undefined) {
      const set = new Set(req.permissions.add_students);
      nextCanAddLL = set.has('learning_licence') ? 1 : 0;
      nextCanAddL = set.has('learning') ? 1 : 0;
      nextCanAddLO = set.has('licence_only') ? 1 : 0;
    }
  }
  const afterPerms = buildInstructorPermissions({
    can_collect_fees: nextCanCollect,
    can_add_extra_classes: nextCanExtra,
    can_add_learning_licence: nextCanAddLL,
    can_add_learning: nextCanAddL,
    can_add_licence_only: nextCanAddLO,
  });

  const at = nowISO();
  const auditQueries = [];
  if (Object.keys(after).length > 0 || !permChanged) {
    auditQueries.push(
      insertBranchAuditQuery(db, {
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'staff.update',
        entity: 'staff',
        entityId: staffId,
        studentId: null,
        summary: `Updated staff member ${nextName}`,
        before: Object.keys(before).length > 0 ? before : null,
        after: Object.keys(after).length > 0 ? after : null,
        client,
        at,
      }),
    );
  }
  if (permChanged) {
    auditQueries.push(
      insertBranchAuditQuery(db, {
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'staff.permissions',
        entity: 'staff',
        entityId: staffId,
        studentId: null,
        summary: `Updated instructor permissions for ${nextName}`,
        before: beforePerms as unknown as Record<string, unknown>,
        after: afterPerms as unknown as Record<string, unknown>,
        client,
        at,
      }),
    );
  }

  const [updatedRows] = await db.batch([
    db
      .update(staff)
      .set({
        name: nextName,
        phone: nextPhone,
        designation: nextDesignation,
        is_instructor: nextIsInstructor,
        monthly_salary_paise: nextSalary,
        join_date: nextJoinDate,
        address: nextAddress,
        notes: nextNotes,
        active: nextActive,
        can_collect_fees: nextCanCollect,
        can_add_extra_classes: nextCanExtra,
        can_add_learning_licence: nextCanAddLL,
        can_add_learning: nextCanAddL,
        can_add_licence_only: nextCanAddLO,
        updated_at: at,
      })
      .where(eq(staff.id, staffId))
      .returning(),
    ...auditQueries,
  ]);

  return toPublicStaff(updatedRows[0]);
}
