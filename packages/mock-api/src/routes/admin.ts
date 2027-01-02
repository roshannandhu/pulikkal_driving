import {
  adminAuditListResponseSchema,
  adminAuditQuerySchema,
  adminBranchSchema,
  adminBranchesListResponseSchema,
  adminCreateBranchRequestSchema,
  adminCreateUserRequestSchema,
  adminUpdateBranchRequestSchema,
  adminUpdateUserRequestSchema,
  adminUsersListResponseSchema,
  adminUsersQuerySchema,
  epAdm07QuerySchema,
  epAdm07ResponseSchema,
  errorMessage,
  errorStatus,
  monthOf,
  todayIST,
  userSchema,
} from '@pulikkal/shared';
import type {
  AdminAuditQuery,
  AdminCreateBranchRequest,
  AdminCreateUserRequest,
  AdminOverviewBranch,
  AdminUpdateBranchRequest,
  AdminUpdateUserRequest,
  AdminUsersQuery,
  EpAdm07Query,
  User,
} from '@pulikkal/shared';
import { createMockStaff } from './staff';
import { createEmptyBranchStore, type StoredUser } from '../seed';
import { appendAdminAudit, setRememberedUserEmail, toBranchRef, toPublicUser } from '../store';
import { computeBranchAlerts, computeBranchMonthAndNow } from './dashboard';
import { MockHttpError, type RouteEntry } from './types';

// D-121: what EP-ADM-06 answers when an admin tries to reset their own password there.
const OWN_PASSWORD_TEXT = 'Use "Password" in your profile menu for your own account.';

// D-149: the designation of a staff record made with a login.
const NEW_STAFF_DESIGNATION = {
  staff: 'Office staff',
  instructor: 'Instructor',
  vehicle_incharge: 'Vehicle in-charge',
} as const;

/** D-121: the user list also says whether a password is set and whether it is locked. Never the password. */
function toAdminUser(user: StoredUser, now: Date): User {
  return {
    ...toPublicUser(user),
    password_state: !user.password ? 'none' : user.must_change_password ? 'starting' : 'set',
    locked: (user.locked_until ?? 0) > now.getTime(),
  };
}

function parsePositiveId(raw: string): number {
  if (!/^[1-9]\d*$/.test(raw)) {
    throw new MockHttpError({
      status: errorStatus('VALIDATION'),
      code: 'VALIDATION',
      message: errorMessage('VALIDATION'),
      fields: { id: 'Invalid ID' },
    });
  }
  return Number(raw);
}

export const adminRoutes: RouteEntry[] = [
  {
    ep: 'EP-ADM-01',
    method: 'GET',
    path: '/api/admin/branches',
    response: adminBranchesListResponseSchema,
    run({ store }) {
      return {
        items: store.central.branches.map((b) => ({ ...b })),
      };
    },
  },
  {
    ep: 'EP-ADM-02',
    method: 'POST',
    path: '/api/admin/branches',
    request: adminCreateBranchRequestSchema,
    response: adminBranchSchema,
    run({ body, user, store, client }) {
      const req = body as AdminCreateBranchRequest;
      const slugTaken = store.central.branches.some((b) => b.slug === req.slug);
      const prefixTaken = store.central.branches.some((b) => b.code_prefix === req.code_prefix);
      if (slugTaken || prefixTaken) {
        const fields: Record<string, string> = {};
        if (slugTaken) fields.slug = 'This branch slug is already in use.';
        if (prefixTaken) fields.code_prefix = 'This code prefix is already in use.';
        throw new MockHttpError({
          status: errorStatus('EXISTS'),
          code: 'EXISTS',
          message: errorMessage('EXISTS'),
          fields,
        });
      }

      const branch = {
        id: store.central.nextBranchId++,
        slug: req.slug,
        name: req.name,
        code_prefix: req.code_prefix,
        db_binding: req.db_binding,
        r2_binding: req.r2_binding,
        wa_sender_id: null,
        active: true,
      };
      store.central.branches.push(branch);
      store.branches.set(branch.slug, createEmptyBranchStore(branch));

      appendAdminAudit({
        actor: user,
        action: 'branch.create',
        entity: 'branches',
        entity_id: branch.id,
        summary: `Created branch ${branch.name} (${branch.code_prefix})`,
        after: { slug: branch.slug, code_prefix: branch.code_prefix },
        client,
      });

      return { ...branch };
    },
  },
  {
    ep: 'EP-ADM-03',
    method: 'PATCH',
    path: '/api/admin/branches/:id',
    request: adminUpdateBranchRequestSchema,
    response: adminBranchSchema,
    run({ params, body, user, store, client }) {
      const id = parsePositiveId(params.id);
      const branch = store.central.branches.find((b) => b.id === id);
      if (!branch) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }

      const req = body as AdminUpdateBranchRequest;
      const before: Record<string, unknown> = {};
      const after: Record<string, unknown> = {};
      if (req.name !== undefined && req.name !== branch.name) {
        before.name = branch.name;
        after.name = req.name;
        branch.name = req.name;
        const bs = store.branches.get(branch.slug);
        if (bs) bs.name = req.name;
      }
      if (req.wa_sender_id !== undefined && req.wa_sender_id !== branch.wa_sender_id) {
        before.wa_sender_id = branch.wa_sender_id;
        after.wa_sender_id = req.wa_sender_id;
        branch.wa_sender_id = req.wa_sender_id;
      }
      if (req.active !== undefined && req.active !== branch.active) {
        before.active = branch.active;
        after.active = req.active;
        branch.active = req.active;
      }

      appendAdminAudit({
        actor: user,
        action: 'branch.update',
        entity: 'branches',
        entity_id: branch.id,
        summary: `Updated branch ${branch.name}`,
        before: Object.keys(before).length > 0 ? before : null,
        after: Object.keys(after).length > 0 ? after : null,
        client,
      });

      return { ...branch };
    },
  },
  {
    ep: 'EP-ADM-04',
    method: 'GET',
    path: '/api/admin/users',
    query: adminUsersQuerySchema,
    response: adminUsersListResponseSchema,
    run({ query, store, now }) {
      const q = query as AdminUsersQuery;
      const branchId = q.branch_id ? Number(q.branch_id) : undefined;
      const activeFilter =
        q.active === undefined ? undefined : q.active === '1' || q.active === 'true';

      const items = store.central.users
        .filter((u) => (branchId === undefined ? true : u.branch_id === branchId))
        .filter((u) => (q.role === undefined ? true : u.role === q.role))
        .filter((u) => (activeFilter === undefined ? true : u.active === activeFilter))
        .map((u) => toAdminUser(u, now));

      return { items };
    },
  },
  {
    ep: 'EP-ADM-05',
    method: 'POST',
    path: '/api/admin/users',
    request: adminCreateUserRequestSchema,
    response: userSchema,
    run({ body, user, store, client, now }) {
      const req = body as AdminCreateUserRequest;
      const duplicate = store.central.users.some((u) => u.email.toLowerCase() === req.email);
      if (duplicate) {
        throw new MockHttpError({
          status: errorStatus('EXISTS'),
          code: 'EXISTS',
          message: errorMessage('EXISTS'),
          fields: { email: 'This email is already added.' },
        });
      }

      const branch =
        req.branch_id != null
          ? store.central.branches.find((b) => b.id === req.branch_id)
          : undefined;

      if (req.role !== 'super_admin' && !branch) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }

      // Rule 22 (D-149): a branch login's staff record, picked (`staff_id`) or made here (`phone`).
      const branchStore = branch ? store.branches.get(branch.slug) : undefined;
      const newStaff =
        req.role !== 'super_admin' && req.phone !== undefined && branchStore
          ? createMockStaff(branchStore, user, client, {
              name: req.name,
              phone: req.phone,
              designation: NEW_STAFF_DESIGNATION[req.role],
              is_instructor: req.role === 'instructor',
              monthly_salary_paise: req.monthly_salary_paise ?? 0,
              join_date: todayIST(now),
            })
          : undefined;

      const created = {
        id: store.central.nextUserId++,
        email: req.email,
        name: req.name,
        role: req.role,
        branch_id: req.role === 'super_admin' ? null : (branch?.id ?? null),
        branch_slug: req.role === 'super_admin' ? null : (branch?.slug ?? null),
        // Every branch login is linked to a staff record (D-109; office staff too since D-149).
        staff_id: req.role === 'super_admin' ? null : (newStaff?.id ?? req.staff_id ?? null),
        picture_url: null,
        active: true,
        last_login_at: null,
        // D-121: a starting password, to be changed at first sign-in.
        password: req.password ?? null,
        must_change_password: Boolean(req.password),
      };
      store.central.users.push(created);
      // docs/05 EP-ADM-05: "sets staff.user_id", so the staff record is no longer offered for a login.
      // Which staff record may be chosen is the server's rule (VALIDATION through "fail next").
      const linkedStaff =
        created.staff_id !== null && branch
          ? store.branches.get(branch.slug)?.staff.find((s) => s.id === created.staff_id)
          : undefined;
      if (linkedStaff) linkedStaff.user_id = created.id;

      appendAdminAudit({
        actor: user,
        action: 'user.create',
        entity: 'users',
        entity_id: created.id,
        summary: `Added user ${created.name} (${created.email})`,
        after: {
          email: created.email,
          role: created.role,
          branch_slug: created.branch_slug,
          starting_password: Boolean(req.password),
        },
        client,
      });

      return toAdminUser(created, now);
    },
  },
  {
    ep: 'EP-ADM-06',
    method: 'PATCH',
    path: '/api/admin/users/:id',
    request: adminUpdateUserRequestSchema,
    response: userSchema,
    run({ params, body, user, store, client, now }) {
      const id = parsePositiveId(params.id);
      const target = store.central.users.find((u) => u.id === id);
      if (!target) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }

      // The rule that the last owner cannot be switched off or demoted is the server's (docs/04);
      // the mock only answers LAST_SUPER_ADMIN through "fail next" (docs/17 section 2.3, rule 1).
      const req = body as AdminUpdateUserRequest;

      if (req.branch_id !== undefined && req.branch_id !== null) {
        const exists = store.central.branches.find((b) => b.id === req.branch_id);
        if (!exists) {
          throw new MockHttpError({
            status: errorStatus('NOT_FOUND'),
            code: 'NOT_FOUND',
            message: errorMessage('NOT_FOUND'),
          });
        }
      }

      // D-121: a new starting password for another person. One's own goes through EP-AUTH-10.
      if (req.new_password !== undefined && user?.id === target.id) {
        throw new MockHttpError({
          status: errorStatus('VALIDATION'),
          code: 'VALIDATION',
          message: errorMessage('VALIDATION'),
          fields: { new_password: OWN_PASSWORD_TEXT },
        });
      }

      const before: Record<string, unknown> = {};
      const after: Record<string, unknown> = {};
      let revokeSession = false;

      if (req.new_password !== undefined) {
        target.password = req.new_password;
        target.must_change_password = true;
        target.failed_logins = 0;
        target.locked_until = null;
        revokeSession = true;
        appendAdminAudit({
          actor: user,
          action: 'user.password_set',
          entity: 'users',
          entity_id: target.id,
          summary: `Set a starting password for ${target.name} (${target.email})`,
          client,
        });
      }

      if (req.name !== undefined && req.name !== target.name) {
        before.name = target.name;
        after.name = req.name;
        target.name = req.name;
      }
      if (req.role !== undefined && req.role !== target.role) {
        before.role = target.role;
        after.role = req.role;
        target.role = req.role;
        revokeSession = true;
        if (req.role === 'super_admin') {
          if (target.branch_id !== null) {
            before.branch_slug = target.branch_slug;
            after.branch_slug = null;
          }
          target.branch_id = null;
          target.branch_slug = null;
          target.staff_id = null;
        }
      }
      if (req.branch_id !== undefined && target.role !== 'super_admin') {
        const nextBranch =
          req.branch_id === null
            ? undefined
            : store.central.branches.find((b) => b.id === req.branch_id);
        const nextBranchId = nextBranch?.id ?? null;
        const nextBranchSlug = nextBranch?.slug ?? null;
        if (nextBranchId !== target.branch_id) {
          before.branch_slug = target.branch_slug;
          after.branch_slug = nextBranchSlug;
          target.branch_id = nextBranchId;
          target.branch_slug = nextBranchSlug;
          revokeSession = true;
        }
      }
      // Rule 22 (D-149): a new record (`phone`) in the user's branch, or a picked one; linked both ways.
      const targetStore = target.branch_slug ? store.branches.get(target.branch_slug) : undefined;
      const nextStaffId =
        req.phone !== undefined && target.role !== 'super_admin' && targetStore
          ? createMockStaff(targetStore, user, client, {
              name: target.name,
              phone: req.phone,
              designation: NEW_STAFF_DESIGNATION[target.role],
              is_instructor: target.role === 'instructor',
              monthly_salary_paise: req.monthly_salary_paise ?? 0,
              join_date: todayIST(store.clock()),
            }).id
          : req.staff_id;
      if (nextStaffId !== undefined && nextStaffId !== target.staff_id) {
        for (const b of store.branches.values()) {
          for (const s of b.staff) if (s.user_id === target.id) s.user_id = null;
        }
        const linked = targetStore?.staff.find((s) => s.id === nextStaffId);
        if (linked) linked.user_id = target.id;
        before.staff_id = target.staff_id;
        after.staff_id = nextStaffId;
        target.staff_id = nextStaffId;
      }
      if (req.active !== undefined && req.active !== target.active) {
        before.active = target.active;
        after.active = req.active;
        target.active = req.active;
        revokeSession = true;
      }

      if (revokeSession && store.rememberedUserEmail === target.email.toLowerCase()) {
        setRememberedUserEmail(null);
      }

      // A request that only sets a password has its own audit row above (D-121).
      if (Object.entries(req).some(([key, value]) => key !== 'new_password' && value !== undefined)) {
        appendAdminAudit({
          actor: user,
          action: req.active === false ? 'user.deactivate' : 'user.update',
          entity: 'users',
          entity_id: target.id,
          summary:
            req.active === false
              ? `Switched off user ${target.name} (${target.email})`
              : `Updated user ${target.name} (${target.email})`,
          before: Object.keys(before).length > 0 ? before : null,
          after: Object.keys(after).length > 0 ? after : null,
          client,
        });
      }

      return toAdminUser(target, now);
    },
  },
  {
    ep: 'EP-ADM-07',
    method: 'GET',
    path: '/api/admin/overview',
    query: epAdm07QuerySchema,
    response: epAdm07ResponseSchema,
    run({ query, store, now }) {
      const q = query as EpAdm07Query;
      const today = todayIST(now);
      const month = q.month ?? monthOf(today);

      const branches: AdminOverviewBranch[] = [];
      let totalActiveFees = 0;
      let totalActivePaid = 0;
      let voidCount = 0;
      let voidAmount = 0;

      const combinedMonth = {
        fee_income_paise: 0,
        other_income_paise: 0,
        expenses_paise: 0,
        net_paise: 0,
        previous: {
          fee_income_paise: 0,
          other_income_paise: 0,
          expenses_paise: 0,
          net_paise: 0,
        },
      };
      const combinedNow = {
        students_active: 0,
        students_learning_licence: 0,
        students_learning: 0,
        students_licence_only: 0,
        outstanding_paise: 0,
        collection_ratio: 0,
        classes_this_month: 0,
        salary_pending_paise: 0,
      };

      for (const b of store.central.branches) {
        if (!b.active) continue;
        const bStore = store.branches.get(b.slug);
        if (!bStore) continue;

        const computed = computeBranchMonthAndNow(bStore, month);
        const alerts = computeBranchAlerts(bStore, store, today);

        branches.push({
          branch: toBranchRef(b),
          month: computed.monthFigures,
          now: computed.nowFigures,
          alerts,
        });

        combinedMonth.fee_income_paise += computed.monthFigures.fee_income_paise;
        combinedMonth.other_income_paise += computed.monthFigures.other_income_paise;
        combinedMonth.expenses_paise += computed.monthFigures.expenses_paise;
        combinedMonth.net_paise += computed.monthFigures.net_paise;
        combinedMonth.previous.fee_income_paise += computed.monthFigures.previous.fee_income_paise;
        combinedMonth.previous.other_income_paise +=
          computed.monthFigures.previous.other_income_paise;
        combinedMonth.previous.expenses_paise += computed.monthFigures.previous.expenses_paise;
        combinedMonth.previous.net_paise += computed.monthFigures.previous.net_paise;

        combinedNow.students_active += computed.nowFigures.students_active;
        combinedNow.students_learning_licence += computed.nowFigures.students_learning_licence;
        combinedNow.students_learning += computed.nowFigures.students_learning;
        combinedNow.students_licence_only += computed.nowFigures.students_licence_only;
        combinedNow.outstanding_paise += computed.nowFigures.outstanding_paise;
        combinedNow.classes_this_month += computed.nowFigures.classes_this_month;
        combinedNow.salary_pending_paise += computed.nowFigures.salary_pending_paise;
        totalActiveFees += computed.totalActiveFees;
        totalActivePaid += computed.totalActivePaid;

        for (const p of bStore.payments) {
          if (p.voided_at !== null && monthOf(p.paid_on) === month) {
            voidCount += 1;
            voidAmount += p.amount_paise;
          }
        }
      }

      combinedNow.collection_ratio =
        totalActiveFees > 0 ? Math.min(1, Math.max(0, totalActivePaid / totalActiveFees)) : 0;

      const senders = store.central.senders.map((s) => {
        const { link_started_at: _unused, ...pub } = s;
        void _unused;
        return { ...pub, branches: [...pub.branches] };
      });

      return {
        month,
        branches,
        combined: {
          month: combinedMonth,
          now: combinedNow,
        },
        senders,
        voids: {
          count: voidCount,
          amount_paise: voidAmount,
        },
      };
    },
  },
  {
    ep: 'EP-ADM-08',
    method: 'GET',
    path: '/api/admin/audit',
    query: adminAuditQuerySchema,
    response: adminAuditListResponseSchema,
    run({ query, store }) {
      const q = query as AdminAuditQuery;
      const limit = q.limit ? Number(q.limit) : 50;
      if (q.cursor !== undefined && !/^\d+$/.test(q.cursor)) {
        throw new MockHttpError({
          status: errorStatus('VALIDATION'),
          code: 'VALIDATION',
          message: errorMessage('VALIDATION'),
          fields: { cursor: 'Invalid cursor' },
        });
      }
      const offset = q.cursor ? Number(q.cursor) : 0;

      const filtered = store.central.adminAudit.filter((row) => {
        const day = todayIST(new Date(row.at));
        if (q.from && day < q.from) return false;
        if (q.to && day > q.to) return false;
        if (q.action && row.action !== q.action) return false;
        return true;
      });

      const items = filtered.slice(offset, offset + limit);
      const nextCursor = offset + limit < filtered.length ? String(offset + limit) : null;
      return { items, next_cursor: nextCursor };
    },
  },
];
