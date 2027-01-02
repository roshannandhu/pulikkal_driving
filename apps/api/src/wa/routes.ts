import {
  epAdm11RequestSchema,
  epAdm13RequestSchema,
  epAdm14RequestSchema,
  epAdm16RequestSchema,
  epWa03RequestSchema,
  epWa04RequestSchema,
  epWa06QuerySchema,
  epWa10RequestSchema,
  epWa11RequestSchema,
  epWa12QuerySchema,
  epWa13RequestSchema,
  epWa15RequestSchema,
} from '@pulikkal/shared/schemas/wa';
import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { parseWithSchema } from '../lib/errors';
import { parsePositiveId, readJsonBody } from '../lib/http';
import { branchMiddleware } from '../middleware/branch';
import { idempotencyMiddleware } from '../middleware/idempotency';
import { registerRouteMetadata, requireRole } from '../middleware/role';
import { sessionMiddleware } from '../middleware/session';
import { announceBranchWa, sendBranchTemplateBatch } from './announce';
import {
  cancelOutboxItem,
  listBranchOutbox,
  markOutboxItemSent,
  retryOutboxItem,
} from './outbox';
import {
  createSenderForAdmin,
  deleteSenderForAdmin,
  getBranchLinkState,
  getBranchWaEstimate,
  getBranchWaStatus,
  getSenderForAdmin,
  listSendersForAdmin,
  pauseAllSendersForAdmin,
  requestBranchSenderLogout,
  requestSenderLinkForAdmin,
  requestSenderLogoutForAdmin,
  setBranchSenderPaused,
  startBranchLink,
  updateSenderForAdmin,
} from './senders';
import {
  listBranchTemplates,
  previewBranchTemplate,
  updateBranchTemplate,
} from './templates';

export const waRoutes = new Hono<AppEnv>();

// ---------------------------------------------------------------------------
// Super Admin WhatsApp sender routes (central DB, EP-ADM-10 to EP-ADM-17)
// ---------------------------------------------------------------------------

// EP-ADM-10: GET /api/admin/wa/senders
registerRouteMetadata('EP-ADM-10', 'GET', '/api/admin/wa/senders', false);
waRoutes.get('/api/admin/wa/senders', sessionMiddleware, requireRole('EP-ADM-10'), async (c) => {
  const result = await listSendersForAdmin(c.env);
  return c.json(result, 200);
});

// EP-ADM-11: POST /api/admin/wa/senders
registerRouteMetadata('EP-ADM-11', 'POST', '/api/admin/wa/senders', false);
waRoutes.post('/api/admin/wa/senders', sessionMiddleware, requireRole('EP-ADM-11'), async (c) => {
  const req = parseWithSchema(epAdm11RequestSchema, await readJsonBody(c));
  const result = await createSenderForAdmin(c.env, c.var.user!, req);
  return c.json(result, 200);
});

// EP-ADM-12: GET /api/admin/wa/senders/:id
registerRouteMetadata('EP-ADM-12', 'GET', '/api/admin/wa/senders/:id', false);
waRoutes.get('/api/admin/wa/senders/:id', sessionMiddleware, requireRole('EP-ADM-12'), async (c) => {
  const id = parsePositiveId(c.req.param('id'));
  const result = await getSenderForAdmin(c.env, id);
  return c.json(result, 200);
});

// EP-ADM-13: PATCH /api/admin/wa/senders/:id
registerRouteMetadata('EP-ADM-13', 'PATCH', '/api/admin/wa/senders/:id', false);
waRoutes.patch('/api/admin/wa/senders/:id', sessionMiddleware, requireRole('EP-ADM-13'), async (c) => {
  const id = parsePositiveId(c.req.param('id'));
  const req = parseWithSchema(epAdm13RequestSchema, await readJsonBody(c));
  const result = await updateSenderForAdmin(c.env, c.var.user!, id, req);
  return c.json(result, 200);
});

// EP-ADM-14: POST /api/admin/wa/senders/:id/link
registerRouteMetadata('EP-ADM-14', 'POST', '/api/admin/wa/senders/:id/link', false);
waRoutes.post('/api/admin/wa/senders/:id/link', sessionMiddleware, requireRole('EP-ADM-14'), async (c) => {
  const id = parsePositiveId(c.req.param('id'));
  const req = parseWithSchema(epAdm14RequestSchema, await readJsonBody(c));
  const result = await requestSenderLinkForAdmin(c.env, c.var.user!, id, req);
  return c.json(result, 200);
});

// EP-ADM-15: POST /api/admin/wa/senders/:id/logout
registerRouteMetadata('EP-ADM-15', 'POST', '/api/admin/wa/senders/:id/logout', false);
waRoutes.post('/api/admin/wa/senders/:id/logout', sessionMiddleware, requireRole('EP-ADM-15'), async (c) => {
  const id = parsePositiveId(c.req.param('id'));
  const result = await requestSenderLogoutForAdmin(c.env, c.var.user!, id);
  return c.json(result, 200);
});

// EP-ADM-16: POST /api/admin/wa/pause-all
registerRouteMetadata('EP-ADM-16', 'POST', '/api/admin/wa/pause-all', false);
waRoutes.post('/api/admin/wa/pause-all', sessionMiddleware, requireRole('EP-ADM-16'), async (c) => {
  const req = parseWithSchema(epAdm16RequestSchema, await readJsonBody(c));
  const result = await pauseAllSendersForAdmin(c.env, c.var.user!, req);
  return c.json(result, 200);
});

// EP-ADM-17: DELETE /api/admin/wa/senders/:id
registerRouteMetadata('EP-ADM-17', 'DELETE', '/api/admin/wa/senders/:id', false);
waRoutes.delete('/api/admin/wa/senders/:id', sessionMiddleware, requireRole('EP-ADM-17'), async (c) => {
  const id = parsePositiveId(c.req.param('id'));
  await deleteSenderForAdmin(c.env, c.var.user!, id);
  return c.body(null, 204);
});

// ---------------------------------------------------------------------------
// Branch WhatsApp routes (branch-scoped, EP-WA-01..04, 06..09, 12..14)
// ---------------------------------------------------------------------------

// EP-WA-01: GET /api/wa/status
registerRouteMetadata('EP-WA-01', 'GET', '/api/wa/status', true);
waRoutes.get('/api/wa/status', sessionMiddleware, branchMiddleware, requireRole('EP-WA-01'), async (c) => {
  const result = await getBranchWaStatus(c.env, c.var.branch!, c.var.d1!);
  return c.json(result, 200);
});

// EP-WA-02: GET /api/wa/templates
registerRouteMetadata('EP-WA-02', 'GET', '/api/wa/templates', true);
waRoutes.get('/api/wa/templates', sessionMiddleware, branchMiddleware, requireRole('EP-WA-02'), async (c) => {
  const result = await listBranchTemplates(c.var.db!);
  return c.json(result, 200);
});

// EP-WA-03: PUT /api/wa/templates/:kind
registerRouteMetadata('EP-WA-03', 'PUT', '/api/wa/templates/:kind', true);
waRoutes.put('/api/wa/templates/:kind', sessionMiddleware, branchMiddleware, requireRole('EP-WA-03'), async (c) => {
  const kind = c.req.param('kind');
  const req = parseWithSchema(epWa03RequestSchema, await readJsonBody(c));
  const result = await updateBranchTemplate(
    c.var.db!,
    c.var.d1!,
    c.var.user!,
    c.var.client ?? null,
    kind,
    req,
  );
  return c.json(result, 200);
});

// EP-WA-04: POST /api/wa/templates/:kind/preview
registerRouteMetadata('EP-WA-04', 'POST', '/api/wa/templates/:kind/preview', true);
waRoutes.post(
  '/api/wa/templates/:kind/preview',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-WA-04'),
  async (c) => {
    const kind = c.req.param('kind');
    const req = parseWithSchema(epWa04RequestSchema, await readJsonBody(c));
    const result = await previewBranchTemplate(c.var.db!, c.var.d1!, kind, req);
    return c.json(result, 200);
  },
);

// EP-WA-06: GET /api/wa/outbox
registerRouteMetadata('EP-WA-06', 'GET', '/api/wa/outbox', true);
waRoutes.get('/api/wa/outbox', sessionMiddleware, branchMiddleware, requireRole('EP-WA-06'), async (c) => {
  const query = parseWithSchema(epWa06QuerySchema, c.req.query());
  const result = await listBranchOutbox(c.var.d1!, query);
  return c.json(result, 200);
});

// EP-WA-07: POST /api/wa/outbox/:id/retry
registerRouteMetadata('EP-WA-07', 'POST', '/api/wa/outbox/:id/retry', true);
waRoutes.post(
  '/api/wa/outbox/:id/retry',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-WA-07'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const result = await retryOutboxItem(c.var.d1!, c.var.user!, c.var.client ?? null, id);
    return c.json(result, 200);
  },
);

// EP-WA-08: POST /api/wa/outbox/:id/cancel
registerRouteMetadata('EP-WA-08', 'POST', '/api/wa/outbox/:id/cancel', true);
waRoutes.post(
  '/api/wa/outbox/:id/cancel',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-WA-08'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const result = await cancelOutboxItem(c.var.d1!, c.var.user!, c.var.client ?? null, id);
    return c.json(result, 200);
  },
);

// EP-WA-09: POST /api/wa/outbox/:id/mark-sent
registerRouteMetadata('EP-WA-09', 'POST', '/api/wa/outbox/:id/mark-sent', true);
waRoutes.post(
  '/api/wa/outbox/:id/mark-sent',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-WA-09'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const result = await markOutboxItemSent(c.var.d1!, c.var.user!, c.var.client ?? null, id);
    return c.json(result, 200);
  },
);

// EP-WA-10: POST /api/wa/announce (Idem)
registerRouteMetadata('EP-WA-10', 'POST', '/api/wa/announce', true);
waRoutes.post(
  '/api/wa/announce',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-WA-10'),
  idempotencyMiddleware('EP-WA-10'),
  async (c) => {
    const req = parseWithSchema(epWa10RequestSchema, await readJsonBody(c));
    const result = await announceBranchWa(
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

// EP-WA-11: POST /api/wa/send-template (Idem)
registerRouteMetadata('EP-WA-11', 'POST', '/api/wa/send-template', true);
waRoutes.post(
  '/api/wa/send-template',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-WA-11'),
  idempotencyMiddleware('EP-WA-11'),
  async (c) => {
    const req = parseWithSchema(epWa11RequestSchema, await readJsonBody(c));
    const result = await sendBranchTemplateBatch(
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

// EP-WA-12: GET /api/wa/estimate
registerRouteMetadata('EP-WA-12', 'GET', '/api/wa/estimate', true);
waRoutes.get('/api/wa/estimate', sessionMiddleware, branchMiddleware, requireRole('EP-WA-12'), async (c) => {
  const query = parseWithSchema(epWa12QuerySchema, c.req.query());
  const result = await getBranchWaEstimate(c.env, c.var.branch!, c.var.d1!, Number(query.count));
  return c.json(result, 200);
});

// EP-WA-13: POST /api/wa/link
registerRouteMetadata('EP-WA-13', 'POST', '/api/wa/link', true);
waRoutes.post('/api/wa/link', sessionMiddleware, branchMiddleware, requireRole('EP-WA-13'), async (c) => {
  const req = parseWithSchema(epWa13RequestSchema, await readJsonBody(c));
  const result = await startBranchLink(c.env, c.var.branch!, c.var.d1!, c.var.user!, req);
  return c.json(result, 200);
});

// EP-WA-14: GET /api/wa/link
registerRouteMetadata('EP-WA-14', 'GET', '/api/wa/link', true);
waRoutes.get('/api/wa/link', sessionMiddleware, branchMiddleware, requireRole('EP-WA-14'), async (c) => {
  const result = await getBranchLinkState(c.env, c.var.branch!);
  return c.json(result, 200);
});

// EP-WA-15: POST /api/wa/pause (D-148)
registerRouteMetadata('EP-WA-15', 'POST', '/api/wa/pause', true);
waRoutes.post('/api/wa/pause', sessionMiddleware, branchMiddleware, requireRole('EP-WA-15'), async (c) => {
  const req = parseWithSchema(epWa15RequestSchema, await readJsonBody(c));
  const result = await setBranchSenderPaused(c.env, c.var.user!, c.var.branch!, c.var.d1!, req.paused);
  return c.json(result, 200);
});

// EP-WA-16: POST /api/wa/logout (D-148)
registerRouteMetadata('EP-WA-16', 'POST', '/api/wa/logout', true);
waRoutes.post('/api/wa/logout', sessionMiddleware, branchMiddleware, requireRole('EP-WA-16'), async (c) => {
  const result = await requestBranchSenderLogout(c.env, c.var.user!, c.var.branch!, c.var.d1!);
  return c.json(result, 200);
});
