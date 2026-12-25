import {
  epJob01QuerySchema,
  epJob01ResponseSchema,
  epJob02RequestSchema,
  epJob04RequestSchema,
  epJob04ResponseSchema,
  epJob05RequestSchema,
  epJob06RequestSchema,
  jobDetailResponseSchema,
  jobPaymentResponseSchema,
} from '@pulikkal/shared/schemas/jobs';
import { Hono } from 'hono';
import type { AppEnv } from '../../env';
import { parseWithSchema } from '../../lib/errors';
import { parsePositiveId, readJsonBody } from '../../lib/http';
import { branchMiddleware } from '../../middleware/branch';
import { idempotencyMiddleware } from '../../middleware/idempotency';
import { registerRouteMetadata, requireRole } from '../../middleware/role';
import { sessionMiddleware } from '../../middleware/session';
import {
  createPaperworkJob,
  getPaperworkJobDetail,
  listBranchJobs,
  recordJobPayment,
  updatePaperworkJob,
  voidJobPayment,
} from './service';

export const jobRoutes = new Hono<AppEnv>();

// EP-JOB-01: GET /api/jobs
registerRouteMetadata('EP-JOB-01', 'GET', '/api/jobs', true);
jobRoutes.get(
  '/api/jobs',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-JOB-01'),
  async (c) => {
    const query = parseWithSchema(epJob01QuerySchema, c.req.query());
    const result = await listBranchJobs(c.var.d1!, query);
    return c.json(epJob01ResponseSchema.parse(result), 200);
  },
);

// EP-JOB-02: POST /api/jobs (Idem)
registerRouteMetadata('EP-JOB-02', 'POST', '/api/jobs', true);
jobRoutes.post(
  '/api/jobs',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-JOB-02'),
  idempotencyMiddleware('EP-JOB-02'),
  async (c) => {
    const body = parseWithSchema(epJob02RequestSchema, await readJsonBody(c));
    const result = await createPaperworkJob(
      c.var.db!,
      c.var.d1!,
      c.var.user!,
      c.var.client ?? null,
      body,
      c.var.idempotency!,
    );
    return c.json(jobDetailResponseSchema.parse(result), 200);
  },
);

// EP-JOB-03: GET /api/jobs/:id
registerRouteMetadata('EP-JOB-03', 'GET', '/api/jobs/:id', true);
jobRoutes.get(
  '/api/jobs/:id',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-JOB-03'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const result = await getPaperworkJobDetail(c.var.d1!, id);
    return c.json(jobDetailResponseSchema.parse(result), 200);
  },
);

// EP-JOB-04: PATCH /api/jobs/:id
registerRouteMetadata('EP-JOB-04', 'PATCH', '/api/jobs/:id', true);
jobRoutes.patch(
  '/api/jobs/:id',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-JOB-04'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const body = parseWithSchema(epJob04RequestSchema, await readJsonBody(c));
    const result = await updatePaperworkJob(
      c.var.db!,
      c.var.d1!,
      c.var.user!,
      c.var.client ?? null,
      id,
      body,
    );
    return c.json(epJob04ResponseSchema.parse(result), 200);
  },
);

// EP-JOB-05: POST /api/jobs/:id/payments (Idem)
registerRouteMetadata('EP-JOB-05', 'POST', '/api/jobs/:id/payments', true);
jobRoutes.post(
  '/api/jobs/:id/payments',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-JOB-05'),
  idempotencyMiddleware('EP-JOB-05'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const body = parseWithSchema(epJob05RequestSchema, await readJsonBody(c));
    const result = await recordJobPayment(
      c.var.d1!,
      c.var.user!,
      c.var.client ?? null,
      id,
      body,
      c.var.idempotency!,
    );
    return c.json(jobPaymentResponseSchema.parse(result), 200);
  },
);

// EP-JOB-06: POST /api/jobs/:id/payments/:txnId/void
registerRouteMetadata('EP-JOB-06', 'POST', '/api/jobs/:id/payments/:txnId/void', true);
jobRoutes.post(
  '/api/jobs/:id/payments/:txnId/void',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-JOB-06'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const txnId = parsePositiveId(c.req.param('txnId'), 'txnId');
    const body = parseWithSchema(epJob06RequestSchema, await readJsonBody(c));
    const result = await voidJobPayment(
      c.var.d1!,
      c.var.user!,
      c.var.client ?? null,
      id,
      txnId,
      body,
    );
    return c.json(jobPaymentResponseSchema.parse(result), 200);
  },
);
