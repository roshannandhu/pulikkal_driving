import {
  createStaffRequestSchema,
  staffDetailResponseSchema,
  staffListResponseSchema,
  staffQuerySchema,
  staffSchema,
  updateStaffRequestSchema,
} from '@pulikkal/shared/schemas/staff';
import { Hono } from 'hono';
import type { AppEnv } from '../../env';
import { parseWithSchema } from '../../lib/errors';
import { parsePositiveId, readJsonBody } from '../../lib/http';
import { branchMiddleware } from '../../middleware/branch';
import { registerRouteMetadata, requireRole } from '../../middleware/role';
import { sessionMiddleware } from '../../middleware/session';
import { createStaff, getStaffDetail, listStaff, updateStaff } from './service';

export const staffRoutes = new Hono<AppEnv>();

// EP-STF-01: GET /api/staff
registerRouteMetadata('EP-STF-01', 'GET', '/api/staff', true);
staffRoutes.get(
  '/api/staff',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-STF-01'),
  async (c) => {
    const query = parseWithSchema(staffQuerySchema, c.req.query());
    const result = await listStaff(c.var.db!, query);
    return c.json(staffListResponseSchema.parse(result), 200);
  },
);

// EP-STF-02: POST /api/staff
registerRouteMetadata('EP-STF-02', 'POST', '/api/staff', true);
staffRoutes.post(
  '/api/staff',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-STF-02'),
  async (c) => {
    const body = parseWithSchema(createStaffRequestSchema, await readJsonBody(c));
    const result = await createStaff(c.var.db!, c.var.user!, c.var.client ?? null, body);
    return c.json(staffSchema.parse(result), 200);
  },
);

// EP-STF-03: GET /api/staff/:id
registerRouteMetadata('EP-STF-03', 'GET', '/api/staff/:id', true);
staffRoutes.get(
  '/api/staff/:id',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-STF-03'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const result = await getStaffDetail(c.var.db!, c.env, id);
    return c.json(staffDetailResponseSchema.parse(result), 200);
  },
);

// EP-STF-04: PATCH /api/staff/:id
registerRouteMetadata('EP-STF-04', 'PATCH', '/api/staff/:id', true);
staffRoutes.patch(
  '/api/staff/:id',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-STF-04'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const body = parseWithSchema(updateStaffRequestSchema, await readJsonBody(c));
    const result = await updateStaff(c.var.db!, c.var.user!, c.var.client ?? null, id, body);
    return c.json(staffSchema.parse(result), 200);
  },
);
