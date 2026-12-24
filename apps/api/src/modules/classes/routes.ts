import { epCls02RequestSchema, epCls03RequestSchema } from '@pulikkal/shared/schemas/classes';
import { Hono } from 'hono';
import type { AppEnv } from '../../env';
import { parseWithSchema } from '../../lib/errors';
import { parsePositiveId, readJsonBody } from '../../lib/http';
import { branchMiddleware } from '../../middleware/branch';
import { idempotencyMiddleware } from '../../middleware/idempotency';
import { registerRouteMetadata, requireRole } from '../../middleware/role';
import { sessionMiddleware } from '../../middleware/session';
import {
  addExtraStudentClasses,
  getStudentClassLog,
  recordStudentClassAction,
} from './service';

export const classRoutes = new Hono<AppEnv>();

// EP-CLS-01: GET /api/students/:id/classes
registerRouteMetadata('EP-CLS-01', 'GET', '/api/students/:id/classes', true);
classRoutes.get(
  '/api/students/:id/classes',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-CLS-01'),
  async (c) => {
    const studentId = parsePositiveId(c.req.param('id'));
    const result = await getStudentClassLog(c.var.db!, c.var.d1!, c.var.user!, studentId);
    return c.json(result, 200);
  },
);

// EP-CLS-02: POST /api/students/:id/classes (Idem)
registerRouteMetadata('EP-CLS-02', 'POST', '/api/students/:id/classes', true);
classRoutes.post(
  '/api/students/:id/classes',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-CLS-02'),
  idempotencyMiddleware('EP-CLS-02'),
  async (c) => {
    const studentId = parsePositiveId(c.req.param('id'));
    const req = parseWithSchema(epCls02RequestSchema, await readJsonBody(c));
    const result = await recordStudentClassAction(
      c.var.db!,
      c.var.d1!,
      c.var.user!,
      c.var.client ?? null,
      c.var.idempotency,
      studentId,
      req,
    );
    return c.json(result, 200);
  },
);

// EP-CLS-03: POST /api/students/:id/extra-classes (Idem)
registerRouteMetadata('EP-CLS-03', 'POST', '/api/students/:id/extra-classes', true);
classRoutes.post(
  '/api/students/:id/extra-classes',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-CLS-03'),
  idempotencyMiddleware('EP-CLS-03'),
  async (c) => {
    const studentId = parsePositiveId(c.req.param('id'));
    const req = parseWithSchema(epCls03RequestSchema, await readJsonBody(c));
    const result = await addExtraStudentClasses(
      c.var.db!,
      c.var.d1!,
      c.var.branch!,
      c.var.user!,
      c.var.client ?? null,
      c.var.idempotency,
      studentId,
      req,
    );
    return c.json(result, 200);
  },
);
