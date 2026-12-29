import {
  epGrp01QuerySchema,
  epGrp02RequestSchema,
  epGrp04RequestSchema,
  epGrp05RequestSchema,
  epGrp08RequestSchema,
  epGrp09RequestSchema,
  epGrp10RequestSchema,
  epGrp12RequestSchema,
  epGrp13RequestSchema,
} from '@pulikkal/shared/schemas/groups';
import { Hono } from 'hono';
import type { AppEnv } from '../../env';
import { parseWithSchema } from '../../lib/errors';
import { parsePositiveId, readJsonBody } from '../../lib/http';
import { branchMiddleware } from '../../middleware/branch';
import { idempotencyMiddleware } from '../../middleware/idempotency';
import { registerRouteMetadata, requireRole } from '../../middleware/role';
import { sessionMiddleware } from '../../middleware/session';
import {
  addMembersToBranchGroup,
  bringInNotJoined,
  checkGroupMembersJoined,
  createBatchGroupPeriod,
  getBranchGroupDetail,
  listBranchGroups,
  markGroupMembersAdded,
  placeWaitingStudents,
  queueDirectWaAddsForGroup,
  removeMemberFromBranchGroup,
  sendGroupInvites,
  updateBranchGroup,
} from './service';

export const groupRoutes = new Hono<AppEnv>();

// EP-GRP-01: GET /api/groups
registerRouteMetadata('EP-GRP-01', 'GET', '/api/groups', true);
groupRoutes.get(
  '/api/groups',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-GRP-01'),
  async (c) => {
    const query = parseWithSchema(epGrp01QuerySchema, c.req.query());
    const result = await listBranchGroups(c.env.DB_CENTRAL, c.var.d1!, c.var.branch!, query);
    return c.json(result, 200);
  },
);

// EP-GRP-02: POST /api/groups/batch (Idem)
registerRouteMetadata('EP-GRP-02', 'POST', '/api/groups/batch', true);
groupRoutes.post(
  '/api/groups/batch',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-GRP-02'),
  idempotencyMiddleware('EP-GRP-02'),
  async (c) => {
    const req = parseWithSchema(epGrp02RequestSchema, await readJsonBody(c));
    const result = await createBatchGroupPeriod(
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

// EP-GRP-03: GET /api/groups/:id
registerRouteMetadata('EP-GRP-03', 'GET', '/api/groups/:id', true);
groupRoutes.get(
  '/api/groups/:id',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-GRP-03'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const result = await getBranchGroupDetail(c.env.DB_CENTRAL, c.var.d1!, c.var.branch!, id);
    return c.json(result, 200);
  },
);

// EP-GRP-04: PATCH /api/groups/:id
registerRouteMetadata('EP-GRP-04', 'PATCH', '/api/groups/:id', true);
groupRoutes.patch(
  '/api/groups/:id',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-GRP-04'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const req = parseWithSchema(epGrp04RequestSchema, await readJsonBody(c));
    const result = await updateBranchGroup(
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

// EP-GRP-05: POST /api/groups/:id/members (Idem)
registerRouteMetadata('EP-GRP-05', 'POST', '/api/groups/:id/members', true);
groupRoutes.post(
  '/api/groups/:id/members',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-GRP-05'),
  idempotencyMiddleware('EP-GRP-05'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const req = parseWithSchema(epGrp05RequestSchema, await readJsonBody(c));
    const result = await addMembersToBranchGroup(
      c.var.db!,
      c.env.DB_CENTRAL,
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

// EP-GRP-06: DELETE /api/groups/:id/members/:studentId
registerRouteMetadata('EP-GRP-06', 'DELETE', '/api/groups/:id/members/:studentId', true);
groupRoutes.delete(
  '/api/groups/:id/members/:studentId',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-GRP-06'),
  async (c) => {
    const groupId = parsePositiveId(c.req.param('id'));
    const studentId = parsePositiveId(c.req.param('studentId'), 'studentId');
    await removeMemberFromBranchGroup(
      c.var.d1!,
      c.var.user!,
      c.var.client ?? null,
      groupId,
      studentId,
    );
    return c.body(null, 204);
  },
);

// EP-GRP-08: POST /api/groups/:id/send-invites (Idem)
registerRouteMetadata('EP-GRP-08', 'POST', '/api/groups/:id/send-invites', true);
groupRoutes.post(
  '/api/groups/:id/send-invites',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-GRP-08'),
  idempotencyMiddleware('EP-GRP-08'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const req = parseWithSchema(epGrp08RequestSchema, await readJsonBody(c));
    const result = await sendGroupInvites(
      c.var.db!,
      c.env.DB_CENTRAL,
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

// EP-GRP-09: POST /api/groups/:id/members/mark-added
registerRouteMetadata('EP-GRP-09', 'POST', '/api/groups/:id/members/mark-added', true);
groupRoutes.post(
  '/api/groups/:id/members/mark-added',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-GRP-09'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const req = parseWithSchema(epGrp09RequestSchema, await readJsonBody(c));
    const result = await markGroupMembersAdded(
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

// EP-GRP-10: POST /api/groups/:id/wa-add (Idem)
registerRouteMetadata('EP-GRP-10', 'POST', '/api/groups/:id/wa-add', true);
groupRoutes.post(
  '/api/groups/:id/wa-add',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-GRP-10'),
  idempotencyMiddleware('EP-GRP-10'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const req = parseWithSchema(epGrp10RequestSchema, await readJsonBody(c));
    const result = await queueDirectWaAddsForGroup(
      c.env.DB_CENTRAL,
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

// EP-GRP-11: POST /api/groups/:id/check-members (Idem)
registerRouteMetadata('EP-GRP-11', 'POST', '/api/groups/:id/check-members', true);
groupRoutes.post(
  '/api/groups/:id/check-members',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-GRP-11'),
  idempotencyMiddleware('EP-GRP-11'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const result = await checkGroupMembersJoined(
      c.env.DB_CENTRAL,
      c.var.d1!,
      c.var.branch!,
      c.var.user!,
      c.var.idempotency,
      id,
    );
    return c.json(result, 200);
  },
);

// EP-GRP-12: POST /api/groups/:id/place-waiting (Idem, D-129)
registerRouteMetadata('EP-GRP-12', 'POST', '/api/groups/:id/place-waiting', true);
groupRoutes.post(
  '/api/groups/:id/place-waiting',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-GRP-12'),
  idempotencyMiddleware('EP-GRP-12'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const req = parseWithSchema(epGrp12RequestSchema, await readJsonBody(c));
    const result = await placeWaitingStudents(
      c.var.db!,
      c.env.DB_CENTRAL,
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

// EP-GRP-13: POST /api/groups/:id/bring-in (Idem, D-129)
registerRouteMetadata('EP-GRP-13', 'POST', '/api/groups/:id/bring-in', true);
groupRoutes.post(
  '/api/groups/:id/bring-in',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-GRP-13'),
  idempotencyMiddleware('EP-GRP-13'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const req = parseWithSchema(epGrp13RequestSchema, await readJsonBody(c));
    const result = await bringInNotJoined(
      c.var.db!,
      c.env.DB_CENTRAL,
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
