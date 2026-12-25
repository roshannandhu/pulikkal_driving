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
} from '@pulikkal/shared/schemas/admin';
import { userSchema } from '@pulikkal/shared/schemas/common';
import { Hono } from 'hono';
import type { AppEnv } from '../../env';
import { AppError, parseWithSchema } from '../../lib/errors';
import { registerRouteMetadata, requireRole } from '../../middleware/role';
import { sessionMiddleware } from '../../middleware/session';
import { getSuperAdminOverview } from './overview.service';
import {
  createAdminBranch,
  createAdminUser,
  getAdminAudit,
  getAdminBranches,
  getAdminUsers,
  updateAdminBranch,
  updateAdminUser,
} from './service';

export const adminRoutes = new Hono<AppEnv>();

function parsePositiveId(raw: string): number {
  if (!/^[1-9]\d*$/.test(raw)) {
    throw new AppError('VALIDATION', { fields: { id: 'Invalid ID' } });
  }
  return Number(raw);
}

async function readJsonBody(c: { req: { json: () => Promise<unknown> } }): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new AppError('VALIDATION', { fields: { _root: 'Invalid JSON body' } });
  }
}

// EP-ADM-01: GET /api/admin/branches
registerRouteMetadata('EP-ADM-01', 'GET', '/api/admin/branches', false);
adminRoutes.get('/api/admin/branches', sessionMiddleware, requireRole('EP-ADM-01'), async (c) => {
  const result = await getAdminBranches(c.env);
  return c.json(adminBranchesListResponseSchema.parse(result), 200);
});

// EP-ADM-02: POST /api/admin/branches
registerRouteMetadata('EP-ADM-02', 'POST', '/api/admin/branches', false);
adminRoutes.post('/api/admin/branches', sessionMiddleware, requireRole('EP-ADM-02'), async (c) => {
  const body = parseWithSchema(adminCreateBranchRequestSchema, await readJsonBody(c));
  const result = await createAdminBranch(c.env, c.var.user!, body);
  return c.json(adminBranchSchema.parse(result), 200);
});

// EP-ADM-03: PATCH /api/admin/branches/:id
registerRouteMetadata('EP-ADM-03', 'PATCH', '/api/admin/branches/:id', false);
adminRoutes.patch(
  '/api/admin/branches/:id',
  sessionMiddleware,
  requireRole('EP-ADM-03'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const body = parseWithSchema(adminUpdateBranchRequestSchema, await readJsonBody(c));
    const result = await updateAdminBranch(c.env, c.var.user!, id, body);
    return c.json(adminBranchSchema.parse(result), 200);
  },
);

// EP-ADM-04: GET /api/admin/users
registerRouteMetadata('EP-ADM-04', 'GET', '/api/admin/users', false);
adminRoutes.get('/api/admin/users', sessionMiddleware, requireRole('EP-ADM-04'), async (c) => {
  const query = parseWithSchema(adminUsersQuerySchema, c.req.query());
  const result = await getAdminUsers(c.env, query);
  return c.json(adminUsersListResponseSchema.parse(result), 200);
});

// EP-ADM-05: POST /api/admin/users
registerRouteMetadata('EP-ADM-05', 'POST', '/api/admin/users', false);
adminRoutes.post('/api/admin/users', sessionMiddleware, requireRole('EP-ADM-05'), async (c) => {
  const body = parseWithSchema(adminCreateUserRequestSchema, await readJsonBody(c));
  const result = await createAdminUser(c.env, c.var.user!, body);
  return c.json(userSchema.parse(result), 200);
});

// EP-ADM-06: PATCH /api/admin/users/:id
registerRouteMetadata('EP-ADM-06', 'PATCH', '/api/admin/users/:id', false);
adminRoutes.patch(
  '/api/admin/users/:id',
  sessionMiddleware,
  requireRole('EP-ADM-06'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const body = parseWithSchema(adminUpdateUserRequestSchema, await readJsonBody(c));
    const result = await updateAdminUser(c.env, c.var.user!, id, body);
    return c.json(userSchema.parse(result), 200);
  },
);

// EP-ADM-07: GET /api/admin/overview
registerRouteMetadata('EP-ADM-07', 'GET', '/api/admin/overview', false);
adminRoutes.get('/api/admin/overview', sessionMiddleware, requireRole('EP-ADM-07'), async (c) => {
  const query = parseWithSchema(epAdm07QuerySchema, c.req.query());
  const result = await getSuperAdminOverview(c.env, query);
  return c.json(epAdm07ResponseSchema.parse(result), 200);
});

// EP-ADM-08: GET /api/admin/audit
registerRouteMetadata('EP-ADM-08', 'GET', '/api/admin/audit', false);
adminRoutes.get('/api/admin/audit', sessionMiddleware, requireRole('EP-ADM-08'), async (c) => {
  const query = parseWithSchema(adminAuditQuerySchema, c.req.query());
  const result = await getAdminAudit(c.env, query);
  return c.json(adminAuditListResponseSchema.parse(result), 200);
});
