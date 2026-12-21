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
  errorMessage,
  errorStatus,
  todayIST,
  userSchema,
} from '@pulikkal/shared';
import type {
  AdminAuditQuery,
  AdminCreateBranchRequest,
  AdminCreateUserRequest,
  AdminUpdateBranchRequest,
  AdminUpdateUserRequest,
  AdminUsersQuery,
} from '@pulikkal/shared';
import { createEmptyBranchStore } from '../seed';
import { appendAdminAudit, setRememberedUserEmail, toPublicUser } from '../store';
import { MockHttpError, type RouteEntry } from './types';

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
    run({ query, store }) {
      const q = query as AdminUsersQuery;
      const branchId = q.branch_id ? Number(q.branch_id) : undefined;
      const activeFilter =
        q.active === undefined ? undefined : q.active === '1' || q.active === 'true';

      const items = store.central.users
        .filter((u) => (branchId === undefined ? true : u.branch_id === branchId))
        .filter((u) => (q.role === undefined ? true : u.role === q.role))
        .filter((u) => (activeFilter === undefined ? true : u.active === activeFilter))
        .map(toPublicUser);

      return { items };
    },
  },
  {
    ep: 'EP-ADM-05',
    method: 'POST',
    path: '/api/admin/users',
    request: adminCreateUserRequestSchema,
    response: userSchema,
    run({ body, user, store, client }) {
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

      const created = {
        id: store.central.nextUserId++,
        email: req.email,
        name: req.name,
        role: req.role,
        branch_id: req.role === 'super_admin' ? null : (branch?.id ?? null),
        branch_slug: req.role === 'super_admin' ? null : (branch?.slug ?? null),
        staff_id: req.role === 'instructor' ? (req.staff_id ?? null) : null,
        picture_url: null,
        active: true,
        last_login_at: null,
      };
      store.central.users.push(created);

      appendAdminAudit({
        actor: user,
        action: 'user.create',
        entity: 'users',
        entity_id: created.id,
        summary: `Added user ${created.name} (${created.email})`,
        after: { email: created.email, role: created.role, branch_slug: created.branch_slug },
        client,
      });

      return toPublicUser(created);
    },
  },
  {
    ep: 'EP-ADM-06',
    method: 'PATCH',
    path: '/api/admin/users/:id',
    request: adminUpdateUserRequestSchema,
    response: userSchema,
    run({ params, body, user, store, client }) {
      const id = parsePositiveId(params.id);
      const target = store.central.users.find((u) => u.id === id);
      if (!target) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }

      const req = body as AdminUpdateUserRequest;
      const activeSuperAdmins = store.central.users.filter(
        (u) => u.role === 'super_admin' && u.active,
      );
      const demotingLastOwner =
        target.role === 'super_admin' &&
        target.active &&
        activeSuperAdmins.length === 1 &&
        ((req.active === false) || (req.role !== undefined && req.role !== 'super_admin'));
      if (demotingLastOwner) {
        throw new MockHttpError({
          status: errorStatus('LAST_SUPER_ADMIN'),
          code: 'LAST_SUPER_ADMIN',
          message: errorMessage('LAST_SUPER_ADMIN'),
        });
      }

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

      const before: Record<string, unknown> = {};
      const after: Record<string, unknown> = {};
      let revokeSession = false;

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
      if (req.staff_id !== undefined && req.staff_id !== target.staff_id) {
        before.staff_id = target.staff_id;
        after.staff_id = req.staff_id;
        target.staff_id = req.staff_id;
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

      return toPublicUser(target);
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
