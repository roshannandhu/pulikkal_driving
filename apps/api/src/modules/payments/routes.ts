import {
  duesQuerySchema,
  epPay08RequestSchema,
  epPay09RequestSchema,
  epPay11RequestSchema,
  epPay12QuerySchema,
  epPay13QuerySchema,
  epPay15RequestSchema,
  paymentsQuerySchema,
  recordPaymentRequestSchema,
  recordRefundRequestSchema,
  voidPaymentRequestSchema,
} from '@pulikkal/shared/schemas/payments';
import { Hono } from 'hono';
import type { AppEnv } from '../../env';
import { AppError, parseWithSchema } from '../../lib/errors';
import { parsePositiveId, readJsonBody } from '../../lib/http';
import { branchMiddleware } from '../../middleware/branch';
import { idempotencyMiddleware } from '../../middleware/idempotency';
import { registerRouteMetadata, requireRole } from '../../middleware/role';
import { sessionMiddleware } from '../../middleware/session';
import { storeReceiptPdf } from '../../wa/receipt-file';
import {
  approvePendingCollection,
  listPendingCollections,
  rejectPendingCollection,
  requestInstructorCollection,
} from './collections.service';
import {
  bulkRemindBranchDues,
  getCashWithInstructors,
  getPaymentReceipt,
  listBranchCashHandovers,
  listBranchDues,
  listBranchPayments,
  recordCashHandover,
  recordStudentPayment,
  recordStudentRefund,
  remindBranchStudentDues,
  voidBranchPayment,
} from './service';

export const paymentRoutes = new Hono<AppEnv>();

// EP-PAY-01: GET /api/payments
registerRouteMetadata('EP-PAY-01', 'GET', '/api/payments', true);
paymentRoutes.get(
  '/api/payments',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-PAY-01'),
  async (c) => {
    const query = parseWithSchema(paymentsQuerySchema, c.req.query());
    const result = await listBranchPayments(c.var.d1!, query);
    return c.json(result, 200);
  },
);

// EP-PAY-04: GET /api/payments/:id
registerRouteMetadata('EP-PAY-04', 'GET', '/api/payments/:id', true);
paymentRoutes.get(
  '/api/payments/:id',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-PAY-04'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const result = await getPaymentReceipt(c.var.db!, c.var.d1!, id);
    return c.json(result, 200);
  },
);

// EP-PAY-05: POST /api/payments/:id/void
registerRouteMetadata('EP-PAY-05', 'POST', '/api/payments/:id/void', true);
paymentRoutes.post(
  '/api/payments/:id/void',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-PAY-05'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const req = parseWithSchema(voidPaymentRequestSchema, await readJsonBody(c));
    const result = await voidBranchPayment(
      c.var.db!,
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

// EP-PAY-02: POST /api/students/:id/payments (Idem)
registerRouteMetadata('EP-PAY-02', 'POST', '/api/students/:id/payments', true);
paymentRoutes.post(
  '/api/students/:id/payments',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-PAY-02'),
  idempotencyMiddleware('EP-PAY-02'),
  async (c) => {
    const studentId = parsePositiveId(c.req.param('id'));
    const req = parseWithSchema(recordPaymentRequestSchema, await readJsonBody(c));
    const result = await recordStudentPayment(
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

// EP-PAY-03: POST /api/students/:id/refunds (Idem)
registerRouteMetadata('EP-PAY-03', 'POST', '/api/students/:id/refunds', true);
paymentRoutes.post(
  '/api/students/:id/refunds',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-PAY-03'),
  idempotencyMiddleware('EP-PAY-03'),
  async (c) => {
    const studentId = parsePositiveId(c.req.param('id'));
    const req = parseWithSchema(recordRefundRequestSchema, await readJsonBody(c));
    const result = await recordStudentRefund(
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

// EP-PAY-09: POST /api/students/:id/collect (Idem; instructors, any current student of the branch, D-136). A request that waits for approval (D-133).
registerRouteMetadata('EP-PAY-09', 'POST', '/api/students/:id/collect', true);
paymentRoutes.post(
  '/api/students/:id/collect',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-PAY-09'),
  idempotencyMiddleware('EP-PAY-09'),
  async (c) => {
    const studentId = parsePositiveId(c.req.param('id'));
    const req = parseWithSchema(epPay09RequestSchema, await readJsonBody(c));
    const result = await requestInstructorCollection(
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

// EP-PAY-13: GET /api/pending-collections (BR-FEE-19, D-133)
registerRouteMetadata('EP-PAY-13', 'GET', '/api/pending-collections', true);
paymentRoutes.get(
  '/api/pending-collections',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-PAY-13'),
  async (c) => {
    const query = parseWithSchema(epPay13QuerySchema, c.req.query());
    const result = await listPendingCollections(c.var.d1!, query);
    return c.json(result, 200);
  },
);

// EP-PAY-14: POST /api/pending-collections/:id/approve (Idem; no body)
registerRouteMetadata('EP-PAY-14', 'POST', '/api/pending-collections/:id/approve', true);
paymentRoutes.post(
  '/api/pending-collections/:id/approve',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-PAY-14'),
  idempotencyMiddleware('EP-PAY-14'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const result = await approvePendingCollection(
      c.var.db!,
      c.var.d1!,
      c.var.branch!,
      c.var.user!,
      c.var.client ?? null,
      c.var.idempotency,
      id,
    );
    return c.json(result, 200);
  },
);

// EP-PAY-15: POST /api/pending-collections/:id/reject (Idem)
registerRouteMetadata('EP-PAY-15', 'POST', '/api/pending-collections/:id/reject', true);
paymentRoutes.post(
  '/api/pending-collections/:id/reject',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-PAY-15'),
  idempotencyMiddleware('EP-PAY-15'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const req = parseWithSchema(epPay15RequestSchema, await readJsonBody(c));
    const result = await rejectPendingCollection(
      c.var.d1!,
      c.var.user!,
      c.var.client ?? null,
      c.var.idempotency,
      id,
      req,
    );
    return c.json(result, 200);
  },
);

// EP-PAY-16: POST /api/payments/:id/receipt-pdf (D-138). The browser's receipt PDF for the payment's WhatsApp.
registerRouteMetadata('EP-PAY-16', 'POST', '/api/payments/:id/receipt-pdf', true);
paymentRoutes.post(
  '/api/payments/:id/receipt-pdf',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-PAY-16'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    let formData: FormData;
    try {
      formData = await c.req.formData();
    } catch {
      throw new AppError('VALIDATION', { fields: { file: 'Expected multipart form data.' } });
    }
    await storeReceiptPdf(c.var.d1!, c.var.files!, id, formData);
    return c.body(null, 204);
  },
);

// EP-PAY-06: GET /api/dues
registerRouteMetadata('EP-PAY-06', 'GET', '/api/dues', true);
paymentRoutes.get(
  '/api/dues',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-PAY-06'),
  async (c) => {
    const query = parseWithSchema(duesQuerySchema, c.req.query());
    const result = await listBranchDues(c.var.d1!, query);
    return c.json(result, 200);
  },
);

// EP-PAY-07: POST /api/students/:id/remind (Idem)
registerRouteMetadata('EP-PAY-07', 'POST', '/api/students/:id/remind', true);
paymentRoutes.post(
  '/api/students/:id/remind',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-PAY-07'),
  idempotencyMiddleware('EP-PAY-07'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const result = await remindBranchStudentDues(
      c.var.db!,
      c.var.d1!,
      c.var.branch!,
      c.var.user!,
      c.var.client ?? null,
      c.var.idempotency,
      id,
    );
    return c.json(result, 200);
  },
);

// EP-PAY-08: POST /api/dues/remind (Idem)
registerRouteMetadata('EP-PAY-08', 'POST', '/api/dues/remind', true);
paymentRoutes.post(
  '/api/dues/remind',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-PAY-08'),
  idempotencyMiddleware('EP-PAY-08'),
  async (c) => {
    const req = parseWithSchema(epPay08RequestSchema, await readJsonBody(c));
    const result = await bulkRemindBranchDues(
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

// EP-PAY-10: GET /api/cash-with-instructors
registerRouteMetadata('EP-PAY-10', 'GET', '/api/cash-with-instructors', true);
paymentRoutes.get(
  '/api/cash-with-instructors',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-PAY-10'),
  async (c) => {
    const result = await getCashWithInstructors(c.var.d1!);
    return c.json(result, 200);
  },
);

// EP-PAY-11: POST /api/cash-handovers (Idem)
registerRouteMetadata('EP-PAY-11', 'POST', '/api/cash-handovers', true);
paymentRoutes.post(
  '/api/cash-handovers',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-PAY-11'),
  idempotencyMiddleware('EP-PAY-11'),
  async (c) => {
    const req = parseWithSchema(epPay11RequestSchema, await readJsonBody(c));
    const result = await recordCashHandover(
      c.var.db!,
      c.var.d1!,
      c.var.user!,
      c.var.client ?? null,
      c.var.idempotency,
      req,
    );
    return c.json(result, 200);
  },
);

// EP-PAY-12: GET /api/cash-handovers
registerRouteMetadata('EP-PAY-12', 'GET', '/api/cash-handovers', true);
paymentRoutes.get(
  '/api/cash-handovers',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-PAY-12'),
  async (c) => {
    const query = parseWithSchema(epPay12QuerySchema, c.req.query());
    const result = await listBranchCashHandovers(c.var.d1!, query);
    return c.json(result, 200);
  },
);
