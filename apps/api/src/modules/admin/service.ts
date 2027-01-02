import type {
  AdminAuditQuery,
  AdminCreateBranchRequest,
  AdminCreateUserRequest,
  AdminUpdateBranchRequest,
  AdminUpdateUserRequest,
  AdminUsersQuery,
  AuditEntry,
  Role,
  User,
} from '@pulikkal/shared/types';
import { eq, sql } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { staff } from '../../db/branch.schema';
import { branches, users } from '../../db/central.schema';
import { createCentralDb } from '../../db/client';
import type { Env } from '../../env';
import { insertAdminAuditQuery } from '../../lib/audit';
import { AppError } from '../../lib/errors';
import { hashPassword } from '../../lib/password';
import { revokeAllUserSessionsQuery } from '../../lib/session';
import { nowISO, todayBusinessDate } from '../../lib/time';
import { hasWorkerBindings, openBranchDbByBinding } from '../../middleware/branch';
import { createStaff } from '../staff/service';
import {
  countActiveSuperAdmins,
  findBranchById,
  findBranchConflicts,
  findSenderById,
  findUserByEmail,
  findUserById,
  listAdminAuditRows,
  listBranches,
  listUsers,
} from './queries';

// D-121: what EP-ADM-06 answers when a Super Admin sends `new_password` for their own account.
const OWN_PASSWORD_TEXT = 'Use "Password" in your profile menu for your own account.';

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function istDayStartUTC(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00.000Z`) - IST_OFFSET_MS).toISOString();
}

function istDayNextStartUTC(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00.000Z`) + DAY_MS - IST_OFFSET_MS).toISOString();
}

function toPublicBranch(row: typeof branches.$inferSelect) {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    code_prefix: row.code_prefix,
    db_binding: row.db_binding,
    r2_binding: row.r2_binding,
    wa_sender_id: row.wa_sender_id ?? null,
    active: row.active === 1,
  };
}

function toPublicUser(row: {
  id: number;
  email: string;
  name: string;
  role: string;
  branch_slug: string | null;
  staff_id: number | null;
  picture_url: string | null;
  active: number;
  last_login_at: string | null;
  password_hash: string | null;
  must_change_password: number;
  locked_until: string | null;
}): User {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role as Role,
    branch_slug: row.branch_slug ?? null,
    staff_id: row.staff_id ?? null,
    picture_url: row.picture_url ?? null,
    active: row.active === 1,
    last_login_at: row.last_login_at ?? null,
    // D-121: whether a password is set and whether sign-in is locked. Never the password or its hash.
    password_state:
      row.password_hash === null ? 'none' : row.must_change_password === 1 ? 'starting' : 'set',
    locked: row.locked_until !== null && row.locked_until > nowISO(),
  };
}

export async function getAdminBranches(env: Env) {
  const db = createCentralDb(env.DB_CENTRAL);
  const rows = await listBranches(db);
  return { items: rows.map(toPublicBranch) };
}

export async function createAdminBranch(env: Env, actor: User, req: AdminCreateBranchRequest) {
  if (!hasWorkerBindings(env, req.db_binding, req.r2_binding)) {
    throw new AppError('UNKNOWN_BINDING');
  }

  const db = createCentralDb(env.DB_CENTRAL);
  const conflicts = await findBranchConflicts(db, {
    slug: req.slug,
    codePrefix: req.code_prefix,
    dbBinding: req.db_binding,
    r2Binding: req.r2_binding,
  });

  if (conflicts.length > 0) {
    const fields: Record<string, string> = {};
    for (const c of conflicts) {
      if (c.slug === req.slug) fields.slug = 'This branch slug is already in use.';
      if (c.code_prefix === req.code_prefix) fields.code_prefix = 'This code prefix is already in use.';
      if (c.db_binding === req.db_binding) fields.db_binding = 'This database binding is already in use.';
      if (c.r2_binding === req.r2_binding) fields.r2_binding = 'This bucket binding is already in use.';
    }
    throw new AppError('EXISTS', { fields });
  }

  const at = nowISO();
  const [insertedRows] = await db.batch([
    db
      .insert(branches)
      .values({
        slug: req.slug,
        name: req.name,
        code_prefix: req.code_prefix,
        db_binding: req.db_binding,
        r2_binding: req.r2_binding,
        wa_sender_id: null,
        active: 1,
        created_at: at,
      })
      .returning(),
    insertAdminAuditQuery(db, {
      actorId: actor.id,
      actorName: actor.name,
      action: 'branch.create',
      entity: 'branches',
      entityId: sql`(SELECT id FROM branches WHERE slug = ${req.slug})`,
      summary: `Created branch ${req.name} (${req.code_prefix})`,
      before: null,
      after: {
        slug: req.slug,
        name: req.name,
        code_prefix: req.code_prefix,
        db_binding: req.db_binding,
        r2_binding: req.r2_binding,
      },
      at,
    }),
  ]);

  return toPublicBranch(insertedRows[0]);
}

export async function updateAdminBranch(
  env: Env,
  actor: User,
  branchId: number,
  req: AdminUpdateBranchRequest,
) {
  const db = createCentralDb(env.DB_CENTRAL);
  const existing = await findBranchById(db, branchId);
  if (!existing) {
    throw new AppError('NOT_FOUND', { entity: 'branch' });
  }

  if (req.wa_sender_id !== undefined && req.wa_sender_id !== null) {
    const sender = await findSenderById(db, req.wa_sender_id);
    if (!sender) {
      throw new AppError('NOT_FOUND', { entity: 'wa_sender' });
    }
  }

  const before: Record<string, unknown> = {};
  const after: Record<string, unknown> = {};
  const nextName = req.name ?? existing.name;
  const nextSenderId = req.wa_sender_id === undefined ? existing.wa_sender_id : req.wa_sender_id;
  const nextActive = req.active === undefined ? existing.active : req.active ? 1 : 0;

  if (nextName !== existing.name) {
    before.name = existing.name;
    after.name = nextName;
  }
  if (nextSenderId !== existing.wa_sender_id) {
    before.wa_sender_id = existing.wa_sender_id;
    after.wa_sender_id = nextSenderId;
  }
  if (nextActive !== existing.active) {
    before.active = existing.active === 1;
    after.active = nextActive === 1;
  }

  const at = nowISO();
  const [updatedRows] = await db.batch([
    db
      .update(branches)
      .set({
        name: nextName,
        wa_sender_id: nextSenderId,
        active: nextActive,
      })
      .where(eq(branches.id, branchId))
      .returning(),
    insertAdminAuditQuery(db, {
      actorId: actor.id,
      actorName: actor.name,
      action: 'branch.update',
      entity: 'branches',
      entityId: branchId,
      summary: `Updated branch ${nextName}`,
      before: Object.keys(before).length > 0 ? before : null,
      after: Object.keys(after).length > 0 ? after : null,
      at,
    }),
  ]);

  return toPublicBranch(updatedRows[0]);
}

export async function getAdminUsers(env: Env, query: AdminUsersQuery) {
  const db = createCentralDb(env.DB_CENTRAL);
  const rows = await listUsers(db, {
    branchId: query.branch_id ? Number(query.branch_id) : undefined,
    role: query.role,
    active:
      query.active === undefined ? undefined : query.active === '1' || query.active === 'true' ? 1 : 0,
  });
  return { items: rows.map(toPublicUser) };
}

type StaffLinkedRole = 'staff' | 'instructor' | 'vehicle_incharge';

/** The roles whose user is linked to a staff record of the branch (docs/03 section 2, D-109; office staff since D-149). */
function isStaffLinkedRole(role: Role): role is StaffLinkedRole {
  return role !== 'super_admin';
}

const NEW_STAFF_DESIGNATION: Record<StaffLinkedRole, string> = {
  staff: 'Office staff',
  instructor: 'Instructor',
  vehicle_incharge: 'Vehicle in-charge',
};

/**
 * D-149 (docs/05 EP-ADM-05): the staff record made with a login, exactly as EP-STF-02 makes one, with its
 * `staff.create` audit row. It is written before the login, which then points at it.
 */
async function makeStaffRecordForLogin(
  branchDb: NonNullable<ReturnType<typeof openBranchDbByBinding>>,
  actor: User,
  role: StaffLinkedRole,
  name: string,
  phone: string,
  monthlySalaryPaise: number | undefined,
): Promise<number> {
  const made = await createStaff(branchDb, actor, null, {
    name,
    phone,
    designation: NEW_STAFF_DESIGNATION[role],
    is_instructor: role === 'instructor',
    monthly_salary_paise: monthlySalaryPaise ?? 0,
    join_date: todayBusinessDate(),
  });
  return made.id;
}

/**
 * The `staff_id` rules of EP-ADM-05 (docs/05 section 5). An instructor's staff record is an active
 * instructor; a Vehicle In-charge's or an office-staff login's (D-149) is any active staff record of the
 * branch with no login, and a missing or wrong one is always VALIDATION (D-109). `ownUserId` is the user
 * being changed, whose own link does not count as "has a login".
 */
function checkLinkedStaffRow(
  role: StaffLinkedRole,
  staffRow: { is_instructor: number; active: number; user_id: number | null } | undefined,
  ownUserId: number | null,
): void {
  const hasOtherLogin = staffRow != null && staffRow.user_id !== null && staffRow.user_id !== ownUserId;
  if (role !== 'instructor') {
    if (!staffRow || staffRow.active !== 1 || hasOtherLogin) {
      throw new AppError('VALIDATION', {
        fields: { staff_id: 'Choose an active staff record of this branch that has no login.' },
      });
    }
    return;
  }
  if (!staffRow || staffRow.is_instructor !== 1 || staffRow.active !== 1) {
    throw new AppError('VALIDATION', {
      fields: { staff_id: 'Choose an active instructor staff record in this branch.' },
    });
  }
  if (hasOtherLogin) {
    throw new AppError('EXISTS', {
      fields: { staff_id: 'This instructor already has a login.' },
    });
  }
}

export async function createAdminUser(env: Env, actor: User, req: AdminCreateUserRequest) {
  const db = createCentralDb(env.DB_CENTRAL);
  const email = req.email.toLowerCase();

  const existing = await findUserByEmail(db, email);
  if (existing) {
    throw new AppError('EXISTS', {
      fields: { email: 'This email is already added.' },
    });
  }

  let targetBranch: typeof branches.$inferSelect | null = null;
  if (req.role !== 'super_admin') {
    if (!req.branch_id) {
      throw new AppError('VALIDATION', {
        fields: { branch_id: 'Choose a branch for this role' },
      });
    }
    targetBranch = await findBranchById(db, req.branch_id);
    if (!targetBranch) {
      throw new AppError('NOT_FOUND', { entity: 'branch' });
    }
  }

  let targetBranchDb: ReturnType<typeof openBranchDbByBinding> = null;
  if (isStaffLinkedRole(req.role)) {
    if (!req.staff_id && req.phone === undefined) {
      throw new AppError('VALIDATION', {
        fields: { staff_id: 'Choose the staff record for this role' },
      });
    }
    targetBranchDb = targetBranch ? openBranchDbByBinding(env, targetBranch.db_binding) : null;
    if (!targetBranchDb) {
      throw new AppError('UNKNOWN_BINDING');
    }
  }
  // D-149: a picked record is checked here; a new one (`phone`) is made below, after every other check.
  if (isStaffLinkedRole(req.role) && req.phone === undefined && req.staff_id && targetBranchDb) {
    const staffRows = await targetBranchDb
      .select({
        id: staff.id,
        is_instructor: staff.is_instructor,
        active: staff.active,
        user_id: staff.user_id,
      })
      .from(staff)
      .where(eq(staff.id, req.staff_id))
      .limit(1);

    checkLinkedStaffRow(req.role, staffRows[0], null);
  }

  const branchId = req.role === 'super_admin' ? null : targetBranch!.id;
  // D-121: an optional starting password. Only its hash is kept; the person chooses their own next.
  const passwordHash = req.password === undefined ? null : await hashPassword(req.password);
  const staffId = !isStaffLinkedRole(req.role)
    ? null
    : req.phone !== undefined
      ? await makeStaffRecordForLogin(targetBranchDb!, actor, req.role, req.name, req.phone, req.monthly_salary_paise)
      : req.staff_id!;
  const at = nowISO();

  const [insertedRows] = await db.batch([
    db
      .insert(users)
      .values({
        email,
        name: req.name,
        role: req.role,
        branch_id: branchId,
        staff_id: staffId,
        active: 1,
        picture_url: null,
        last_login_at: null,
        created_at: at,
        created_by: actor.id,
        password_hash: passwordHash,
        password_set_at: passwordHash === null ? null : at,
        must_change_password: passwordHash === null ? 0 : 1,
      })
      .returning(),
    insertAdminAuditQuery(db, {
      actorId: actor.id,
      actorName: actor.name,
      action: 'user.create',
      entity: 'users',
      entityId: sql`(SELECT id FROM users WHERE email = ${email})`,
      summary: `Added user ${req.name} (${email})`,
      before: null,
      after: {
        email,
        role: req.role,
        branch_slug: targetBranch?.slug ?? null,
        staff_id: staffId,
        starting_password: passwordHash !== null,
      },
      at,
    }),
  ]);

  const created = insertedRows[0];
  if (isStaffLinkedRole(req.role) && targetBranchDb && staffId !== null) {
    await targetBranchDb
      .update(staff)
      .set({ user_id: created.id, updated_at: at })
      .where(eq(staff.id, staffId));
  }

  return toPublicUser({
    ...created,
    branch_slug: targetBranch?.slug ?? null,
  });
}

export async function updateAdminUser(
  env: Env,
  actor: User,
  userId: number,
  req: AdminUpdateUserRequest,
) {
  const db = createCentralDb(env.DB_CENTRAL);
  const existing = await findUserById(db, userId);
  if (!existing) {
    throw new AppError('NOT_FOUND', { entity: 'user' });
  }

  const nextRole = (req.role ?? existing.role) as Role;
  const nextActive = req.active === undefined ? existing.active : req.active ? 1 : 0;

  if (existing.role === 'super_admin' && existing.active === 1) {
    if (nextRole !== 'super_admin' || nextActive === 0) {
      const superAdminCount = await countActiveSuperAdmins(db);
      if (superAdminCount <= 1) {
        throw new AppError('LAST_SUPER_ADMIN');
      }
    }
  }

  let nextBranchId: number | null;
  if (nextRole === 'super_admin') {
    nextBranchId = null;
  } else if (req.branch_id !== undefined) {
    nextBranchId = req.branch_id;
  } else {
    nextBranchId = existing.branch_id;
  }

  let nextBranchSlug: string | null = null;
  let nextBranch: typeof branches.$inferSelect | null = null;
  if (nextRole !== 'super_admin') {
    if (!nextBranchId) {
      throw new AppError('VALIDATION', {
        fields: { branch_id: 'Choose a branch for this role' },
      });
    }
    nextBranch = await findBranchById(db, nextBranchId);
    if (!nextBranch) {
      throw new AppError('NOT_FOUND', { entity: 'branch' });
    }
    nextBranchSlug = nextBranch.slug;
  } else if (req.branch_id !== undefined && req.branch_id !== null) {
    throw new AppError('VALIDATION', {
      fields: { branch_id: 'Owner accounts are not tied to a single branch' },
    });
  }

  let nextStaffId: number | null;
  let nextBranchDb: ReturnType<typeof openBranchDbByBinding> = null;
  if (isStaffLinkedRole(nextRole)) {
    // A staff id belongs to one branch, so any staff-linked role moved to another branch must be
    // given a staff record there; the old id would point at somebody else (D-109, B14). A change
    // to Vehicle In-charge also requires an explicit staff_id when coming from another role.
    const sameBranch = nextBranchId === existing.branch_id;
    const carriesOver =
      sameBranch && (nextRole !== 'vehicle_incharge' || existing.role === 'vehicle_incharge');
    nextStaffId = req.staff_id !== undefined ? req.staff_id : carriesOver ? existing.staff_id : null;
    // D-149: an office-staff login from before D-149 may stay without a record while its role and branch stay.
    const mayStayUnlinked = nextRole === 'staff' && existing.role === 'staff' && sameBranch;
    if (!nextStaffId && req.phone === undefined && !mayStayUnlinked) {
      throw new AppError('VALIDATION', {
        fields: { staff_id: 'Choose the staff record for this role' },
      });
    }
    nextBranchDb = nextBranch ? openBranchDbByBinding(env, nextBranch.db_binding) : null;
    if (!nextBranchDb) {
      throw new AppError('UNKNOWN_BINDING');
    }
    // docs/05 EP-ADM-06: the staff_id rules apply to a change of role, of staff record or of
    // branch only. A login whose link is untouched can always be renamed or switched off, even
    // when its staff record has since been made inactive (docs/12: a switched-off user stops at
    // the next request).
    const linkChanged =
      nextRole !== existing.role ||
      nextStaffId !== existing.staff_id ||
      nextBranchId !== existing.branch_id;
    if (linkChanged && nextStaffId && req.phone === undefined) {
      const staffRows = await nextBranchDb
        .select({
          id: staff.id,
          is_instructor: staff.is_instructor,
          active: staff.active,
          user_id: staff.user_id,
        })
        .from(staff)
        .where(eq(staff.id, nextStaffId))
        .limit(1);
      checkLinkedStaffRow(nextRole, staffRows[0], userId);
    }
  } else {
    nextStaffId = null;
  }

  // D-121: a new starting password is for another person. One's own goes through EP-AUTH-10.
  if (req.new_password !== undefined && actor.id === userId) {
    throw new AppError('VALIDATION', { fields: { new_password: OWN_PASSWORD_TEXT } });
  }
  const passwordHash = req.new_password === undefined ? null : await hashPassword(req.new_password);
  // A request that only sets a password writes `user.password_set` and no `user.update` row.
  const onlyPassword =
    passwordHash !== null &&
    Object.entries(req).every(([key, value]) => key === 'new_password' || value === undefined);

  const nextName = req.name ?? existing.name;
  // D-149: a new staff record for the login, made after every check and before the user row points at it.
  if (req.phone !== undefined && isStaffLinkedRole(nextRole) && nextBranchDb) {
    nextStaffId = await makeStaffRecordForLogin(
      nextBranchDb,
      actor,
      nextRole,
      nextName,
      req.phone,
      req.monthly_salary_paise,
    );
  }
  const before: Record<string, unknown> = {};
  const after: Record<string, unknown> = {};

  if (nextName !== existing.name) {
    before.name = existing.name;
    after.name = nextName;
  }
  if (nextRole !== existing.role) {
    before.role = existing.role;
    after.role = nextRole;
  }
  if (nextBranchId !== existing.branch_id) {
    before.branch_slug = existing.branch_slug;
    after.branch_slug = nextBranchSlug;
  }
  if (nextStaffId !== existing.staff_id) {
    before.staff_id = existing.staff_id;
    after.staff_id = nextStaffId;
  }
  if (nextActive !== existing.active) {
    before.active = existing.active === 1;
    after.active = nextActive === 1;
  }

  const shouldRevokeSessions =
    nextRole !== existing.role ||
    nextBranchId !== existing.branch_id ||
    nextActive !== existing.active ||
    passwordHash !== null;

  const at = nowISO();
  const auditAction =
    nextActive === 0 && existing.active === 1 ? 'user.deactivate' : 'user.update';
  const summary =
    auditAction === 'user.deactivate'
      ? `Switched off user ${nextName} (${existing.email})`
      : `Updated user ${nextName} (${existing.email})`;

  const updateUserQuery = db
    .update(users)
    .set({
      name: nextName,
      role: nextRole,
      branch_id: nextBranchId,
      staff_id: nextStaffId,
      active: nextActive,
      // D-121: the new hash, the forced change, and the unlock, in the same statement.
      ...(passwordHash === null
        ? {}
        : {
            password_hash: passwordHash,
            password_set_at: at,
            must_change_password: 1,
            failed_logins: 0,
            locked_until: null,
          }),
    })
    .where(eq(users.id, userId))
    .returning();

  // One batch (AGENTS.md rule 5): the user row, the sessions, and one audit row for each change.
  const rest: BatchItem<'sqlite'>[] = [];
  if (shouldRevokeSessions) {
    rest.push(revokeAllUserSessionsQuery(db, userId, at));
  }
  if (passwordHash !== null) {
    // The row says that a password was set, never the password or its hash.
    rest.push(
      insertAdminAuditQuery(db, {
        actorId: actor.id,
        actorName: actor.name,
        action: 'user.password_set',
        entity: 'users',
        entityId: userId,
        summary: `Set a starting password for ${existing.name} (${existing.email})`,
        at,
      }),
    );
  }
  if (!onlyPassword) {
    rest.push(
      insertAdminAuditQuery(db, {
        actorId: actor.id,
        actorName: actor.name,
        action: auditAction,
        entity: 'users',
        entityId: userId,
        summary,
        before: Object.keys(before).length > 0 ? before : null,
        after: Object.keys(after).length > 0 ? after : null,
        at,
      }),
    );
  }

  const [updatedRows] = await db.batch([updateUserQuery, ...rest]);

  const staffLinkChanged =
    existing.role !== nextRole || existing.branch_id !== nextBranchId || existing.staff_id !== nextStaffId;

  if (
    staffLinkChanged &&
    isStaffLinkedRole(existing.role as Role) &&
    existing.branch_id !== null &&
    existing.staff_id !== null
  ) {
    const oldBranch = await findBranchById(db, existing.branch_id);
    const oldBranchDb = oldBranch ? openBranchDbByBinding(env, oldBranch.db_binding) : null;
    if (oldBranchDb) {
      await oldBranchDb
        .update(staff)
        .set({ user_id: null, updated_at: at })
        .where(eq(staff.id, existing.staff_id));
    }
  }

  if (staffLinkChanged && isStaffLinkedRole(nextRole) && nextBranchDb && nextStaffId !== null) {
    await nextBranchDb
      .update(staff)
      .set({ user_id: userId, updated_at: at })
      .where(eq(staff.id, nextStaffId));
  }

  return toPublicUser({
    ...updatedRows[0],
    branch_slug: nextBranchSlug,
  });
}

export async function getAdminAudit(env: Env, query: AdminAuditQuery) {
  const db = createCentralDb(env.DB_CENTRAL);
  const limit = query.limit ? Number(query.limit) : 50;

  let cursorId: number | undefined;
  if (query.cursor !== undefined) {
    if (!/^[1-9]\d*$/.test(query.cursor)) {
      throw new AppError('VALIDATION', { fields: { cursor: 'Invalid cursor' } });
    }
    cursorId = Number(query.cursor);
  }

  const rows = await listAdminAuditRows(db, {
    fromUtcStart: query.from ? istDayStartUTC(query.from) : undefined,
    toUtcEnd: query.to ? istDayNextStartUTC(query.to) : undefined,
    action: query.action,
    cursorId,
    limit,
  });

  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;

  const items: AuditEntry[] = pageRows.map((row) => ({
    id: row.id,
    at: row.at,
    actor_name: row.actor_name,
    actor_role: row.actor_role ?? 'system',
    action: row.action,
    entity: row.entity,
    entity_id: row.entity_id ?? null,
    student: null,
    summary: row.summary,
    before: row.before_json ? (JSON.parse(row.before_json) as Record<string, unknown>) : null,
    after: row.after_json ? (JSON.parse(row.after_json) as Record<string, unknown>) : null,
    client: null,
  }));

  const nextCursor = hasMore && pageRows.length > 0 ? String(pageRows[pageRows.length - 1].id) : null;
  return { items, next_cursor: nextCursor };
}
