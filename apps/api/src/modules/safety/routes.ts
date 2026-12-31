import {
  epSaf01QuerySchema,
  epSaf02RequestSchema,
  epSaf04RequestSchema,
  epSaf05RequestSchema,
  epSaf06RequestSchema,
  epSaf08RequestSchema,
  epSaf09RequestSchema,
  epSaf10QuerySchema,
} from '@pulikkal/shared/schemas/safety';
import { Hono } from 'hono';
import type { AppEnv } from '../../env';
import { parseWithSchema } from '../../lib/errors';
import { parsePositiveId, readJsonBody } from '../../lib/http';
import { branchMiddleware } from '../../middleware/branch';
import { idempotencyMiddleware } from '../../middleware/idempotency';
import { registerRouteMetadata, requireRole } from '../../middleware/role';
import { sessionMiddleware } from '../../middleware/session';
import {
  addSafetyClassInvitees,
  cancelBranchSafetyClass,
  copySafetyClassToNext,
  createBranchSafetyClass,
  getBranchSafetyClassDetail,
  listBranchSafetyClasses,
  listSafetyClassCandidates,
  markSafetyClassAttendance,
  removeSafetyClassInvitee,
  updateBranchSafetyClass,
} from './service';

export const safetyRoutes = new Hono<AppEnv>();

// EP-SAF-10: GET /api/safety-classes/candidates (must precede /:id)
registerRouteMetadata('EP-SAF-10', 'GET', '/api/safety-classes/candidates', true);
safetyRoutes.get(
  '/api/safety-classes/candidates',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-SAF-10'),
  async (c) => {
    const query = parseWithSchema(epSaf10QuerySchema, c.req.query());
    const result = await listSafetyClassCandidates(c.var.d1!, query);
    return c.json(result, 200);
  },
);

// EP-SAF-01: GET /api/safety-classes
registerRouteMetadata('EP-SAF-01', 'GET', '/api/safety-classes', true);
safetyRoutes.get(
  '/api/safety-classes',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-SAF-01'),
  async (c) => {
    const query = parseWithSchema(epSaf01QuerySchema, c.req.query());
    const result = await listBranchSafetyClasses(c.var.d1!, query);
    return c.json(result, 200);
  },
);

// EP-SAF-02: POST /api/safety-classes (Idem)
registerRouteMetadata('EP-SAF-02', 'POST', '/api/safety-classes', true);
safetyRoutes.post(
  '/api/safety-classes',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-SAF-02'),
  idempotencyMiddleware('EP-SAF-02'),
  async (c) => {
    const req = parseWithSchema(epSaf02RequestSchema, await readJsonBody(c));
    const result = await createBranchSafetyClass(
      c.var.db!,
      c.env.DB_CENTRAL,
      c.var.d1!,
      c.var.branch!,
      c.var.user!,
      c.var.client ?? null,
      c.var.idempotency,
      req,
    );
    return c.json(result, 200);
  },
);

// EP-SAF-03: GET /api/safety-classes/:id
registerRouteMetadata('EP-SAF-03', 'GET', '/api/safety-classes/:id', true);
safetyRoutes.get(
  '/api/safety-classes/:id',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-SAF-03'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const result = await getBranchSafetyClassDetail(c.var.d1!, id);
    return c.json(result, 200);
  },
);

// EP-SAF-04: PATCH /api/safety-classes/:id
registerRouteMetadata('EP-SAF-04', 'PATCH', '/api/safety-classes/:id', true);
safetyRoutes.patch(
  '/api/safety-classes/:id',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-SAF-04'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const req = parseWithSchema(epSaf04RequestSchema, await readJsonBody(c));
    const result = await updateBranchSafetyClass(
      c.var.db!,
      c.env.DB_CENTRAL,
      c.var.d1!,
      c.var.branch!,
      c.var.user!,
      c.var.client ?? null,
      id,
      req,
    );
    return c.json(result, 200);
  },
);

// EP-SAF-05: POST /api/safety-classes/:id/cancel
registerRouteMetadata('EP-SAF-05', 'POST', '/api/safety-classes/:id/cancel', true);
safetyRoutes.post(
  '/api/safety-classes/:id/cancel',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-SAF-05'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const req = parseWithSchema(epSaf05RequestSchema, await readJsonBody(c));
    const result = await cancelBranchSafetyClass(
      c.var.db!,
      c.env.DB_CENTRAL,
      c.var.d1!,
      c.var.branch!,
      c.var.user!,
      c.var.client ?? null,
      id,
      req,
    );
    return c.json(result, 200);
  },
);

// EP-SAF-06: POST /api/safety-classes/:id/invitees (Idem)
registerRouteMetadata('EP-SAF-06', 'POST', '/api/safety-classes/:id/invitees', true);
safetyRoutes.post(
  '/api/safety-classes/:id/invitees',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-SAF-06'),
  idempotencyMiddleware('EP-SAF-06'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const req = parseWithSchema(epSaf06RequestSchema, await readJsonBody(c));
    const result = await addSafetyClassInvitees(
      c.var.db!,
      c.var.d1!,
      c.var.branch!,
      c.var.user!,
      c.var.client ?? null,
      c.var.idempotency,
      id,
      req,
    );
    return c.json(result, 200);
  },
);

// EP-SAF-07: DELETE /api/safety-classes/:id/invitees/:studentId
registerRouteMetadata('EP-SAF-07', 'DELETE', '/api/safety-classes/:id/invitees/:studentId', true);
safetyRoutes.delete(
  '/api/safety-classes/:id/invitees/:studentId',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-SAF-07'),
  async (c) => {
    const classId = parsePositiveId(c.req.param('id'));
    const studentId = parsePositiveId(c.req.param('studentId'), 'studentId');
    await removeSafetyClassInvitee(
      c.var.d1!,
      c.var.user!,
      c.var.client ?? null,
      classId,
      studentId,
    );
    return c.body(null, 204);
  },
);

// EP-SAF-08: PUT /api/safety-classes/:id/attendance
registerRouteMetadata('EP-SAF-08', 'PUT', '/api/safety-classes/:id/attendance', true);
safetyRoutes.put(
  '/api/safety-classes/:id/attendance',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-SAF-08'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const req = parseWithSchema(epSaf08RequestSchema, await readJsonBody(c));
    const result = await markSafetyClassAttendance(
      c.var.d1!,
      c.var.user!,
      c.var.client ?? null,
      id,
      req,
    );
    return c.json(result, 200);
  },
);

// EP-SAF-09: POST /api/safety-classes/:id/copy (Idem)
registerRouteMetadata('EP-SAF-09', 'POST', '/api/safety-classes/:id/copy', true);
safetyRoutes.post(
  '/api/safety-classes/:id/copy',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-SAF-09'),
  idempotencyMiddleware('EP-SAF-09'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const req = parseWithSchema(epSaf09RequestSchema, await readJsonBody(c));
    const result = await copySafetyClassToNext(
      c.var.db!,
      c.var.d1!,
      c.var.branch!,
      c.var.user!,
      c.var.client ?? null,
      c.var.idempotency,
      id,
      req,
    );
    return c.json(result, 200);
  },
);
