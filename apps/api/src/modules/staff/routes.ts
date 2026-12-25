import { monthSchema } from '@pulikkal/shared/schemas/common';
import {
  epStf05QuerySchema,
  epStf05ResponseSchema,
  epStf06RequestSchema,
  epStf07RequestSchema,
  epStf07ResponseSchema,
  epStf08QuerySchema,
  epStf08ResponseSchema,
  salaryMonthSchema,
} from '@pulikkal/shared/schemas/salary';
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
import { AppError, parseWithSchema } from '../../lib/errors';
import { parsePositiveId, readJsonBody } from '../../lib/http';
import { branchMiddleware } from '../../middleware/branch';
import { idempotencyMiddleware } from '../../middleware/idempotency';
import { registerRouteMetadata, requireRole } from '../../middleware/role';
import { sessionMiddleware } from '../../middleware/session';
import {
  getSalaryOverview,
  getStaffSalaryYear,
  recordStaffSalaryPayment,
  setStaffSalaryPayable,
} from './salary.service';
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

// EP-STF-05: GET /api/staff/:id/salary
registerRouteMetadata('EP-STF-05', 'GET', '/api/staff/:id/salary', true);
staffRoutes.get(
  '/api/staff/:id/salary',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-STF-05'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const query = parseWithSchema(epStf05QuerySchema, c.req.query());
    const result = await getStaffSalaryYear(c.var.db!, c.var.d1!, id, query);
    return c.json(epStf05ResponseSchema.parse(result), 200);
  },
);

// EP-STF-06: PUT /api/staff/:id/salary/:month
registerRouteMetadata('EP-STF-06', 'PUT', '/api/staff/:id/salary/:month', true);
staffRoutes.put(
  '/api/staff/:id/salary/:month',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-STF-06'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const monthParsed = monthSchema.safeParse(c.req.param('month'));
    if (!monthParsed.success) {
      throw new AppError('VALIDATION', {
        fields: { month: 'Expected month in YYYY-MM format.' },
      });
    }
    const body = parseWithSchema(epStf06RequestSchema, await readJsonBody(c));
    const result = await setStaffSalaryPayable(
      c.var.db!,
      c.var.d1!,
      c.var.user!,
      c.var.client ?? null,
      id,
      monthParsed.data,
      body,
    );
    return c.json(salaryMonthSchema.parse(result), 200);
  },
);

// EP-STF-07: POST /api/staff/:id/salary-payments (Idem)
registerRouteMetadata('EP-STF-07', 'POST', '/api/staff/:id/salary-payments', true);
staffRoutes.post(
  '/api/staff/:id/salary-payments',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-STF-07'),
  idempotencyMiddleware('EP-STF-07'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const body = parseWithSchema(epStf07RequestSchema, await readJsonBody(c));
    const result = await recordStaffSalaryPayment(
      c.var.db!,
      c.var.d1!,
      c.var.user!,
      c.var.client ?? null,
      id,
      body,
      c.var.idempotency!,
    );
    return c.json(epStf07ResponseSchema.parse(result), 200);
  },
);

// EP-STF-08: GET /api/salary
registerRouteMetadata('EP-STF-08', 'GET', '/api/salary', true);
staffRoutes.get(
  '/api/salary',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-STF-08'),
  async (c) => {
    const query = parseWithSchema(epStf08QuerySchema, c.req.query());
    const result = await getSalaryOverview(c.var.d1!, query);
    return c.json(epStf08ResponseSchema.parse(result), 200);
  },
);
