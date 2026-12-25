import {
  categorySchema,
  epTxn01QuerySchema,
  epTxn01ResponseSchema,
  epTxn02RequestSchema,
  epTxn02ResponseSchema,
  epTxn03RequestSchema,
  epTxn03ResponseSchema,
  epTxn04RequestSchema,
  epTxn04ResponseSchema,
  epTxn05QuerySchema,
  epTxn05ResponseSchema,
  epTxn06RequestSchema,
  epTxn07RequestSchema,
  epTxn08ResponseSchema,
} from '@pulikkal/shared/schemas/money';
import { Hono } from 'hono';
import type { AppEnv } from '../../env';
import { parseWithSchema } from '../../lib/errors';
import { parsePositiveId, readJsonBody } from '../../lib/http';
import { branchMiddleware } from '../../middleware/branch';
import { idempotencyMiddleware } from '../../middleware/idempotency';
import { registerRouteMetadata, requireRole } from '../../middleware/role';
import { sessionMiddleware } from '../../middleware/session';
import {
  createBranchCategory,
  createBranchTransaction,
  listBranchCategories,
  listBranchPetrolVehicles,
  listBranchTransactions,
  updateBranchCategory,
  updateBranchTransaction,
  voidBranchTransaction,
} from './service';

export const transactionRoutes = new Hono<AppEnv>();

// EP-TXN-01: GET /api/transactions
registerRouteMetadata('EP-TXN-01', 'GET', '/api/transactions', true);
transactionRoutes.get(
  '/api/transactions',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-TXN-01'),
  async (c) => {
    const query = parseWithSchema(epTxn01QuerySchema, c.req.query());
    const result = await listBranchTransactions(c.var.d1!, query);
    return c.json(epTxn01ResponseSchema.parse(result), 200);
  },
);

// EP-TXN-02: POST /api/transactions (Idem)
registerRouteMetadata('EP-TXN-02', 'POST', '/api/transactions', true);
transactionRoutes.post(
  '/api/transactions',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-TXN-02'),
  idempotencyMiddleware('EP-TXN-02'),
  async (c) => {
    const body = parseWithSchema(epTxn02RequestSchema, await readJsonBody(c));
    const result = await createBranchTransaction(
      c.var.d1!,
      c.var.user!,
      c.var.client ?? null,
      body,
      c.var.idempotency!,
    );
    return c.json(epTxn02ResponseSchema.parse(result), 200);
  },
);

// EP-TXN-03: PATCH /api/transactions/:id
registerRouteMetadata('EP-TXN-03', 'PATCH', '/api/transactions/:id', true);
transactionRoutes.patch(
  '/api/transactions/:id',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-TXN-03'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const body = parseWithSchema(epTxn03RequestSchema, await readJsonBody(c));
    const result = await updateBranchTransaction(
      c.var.d1!,
      c.var.user!,
      c.var.client ?? null,
      id,
      body,
    );
    return c.json(epTxn03ResponseSchema.parse(result), 200);
  },
);

// EP-TXN-04: POST /api/transactions/:id/void
registerRouteMetadata('EP-TXN-04', 'POST', '/api/transactions/:id/void', true);
transactionRoutes.post(
  '/api/transactions/:id/void',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-TXN-04'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const body = parseWithSchema(epTxn04RequestSchema, await readJsonBody(c));
    const result = await voidBranchTransaction(
      c.var.d1!,
      c.var.user!,
      c.var.client ?? null,
      id,
      body,
    );
    return c.json(epTxn04ResponseSchema.parse(result), 200);
  },
);

// EP-TXN-05: GET /api/expense-categories
registerRouteMetadata('EP-TXN-05', 'GET', '/api/expense-categories', true);
transactionRoutes.get(
  '/api/expense-categories',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-TXN-05'),
  async (c) => {
    const query = parseWithSchema(epTxn05QuerySchema, c.req.query());
    const result = await listBranchCategories(c.var.d1!, query);
    return c.json(epTxn05ResponseSchema.parse(result), 200);
  },
);

// EP-TXN-06: POST /api/expense-categories
registerRouteMetadata('EP-TXN-06', 'POST', '/api/expense-categories', true);
transactionRoutes.post(
  '/api/expense-categories',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-TXN-06'),
  async (c) => {
    const body = parseWithSchema(epTxn06RequestSchema, await readJsonBody(c));
    const result = await createBranchCategory(c.var.d1!, body);
    return c.json(categorySchema.parse(result), 200);
  },
);

// EP-TXN-07: PATCH /api/expense-categories/:id
registerRouteMetadata('EP-TXN-07', 'PATCH', '/api/expense-categories/:id', true);
transactionRoutes.patch(
  '/api/expense-categories/:id',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-TXN-07'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const body = parseWithSchema(epTxn07RequestSchema, await readJsonBody(c));
    const result = await updateBranchCategory(c.var.d1!, id, body);
    return c.json(categorySchema.parse(result), 200);
  },
);

// EP-TXN-08: GET /api/vehicles
registerRouteMetadata('EP-TXN-08', 'GET', '/api/vehicles', true);
transactionRoutes.get(
  '/api/vehicles',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-TXN-08'),
  async (c) => {
    const result = await listBranchPetrolVehicles(c.var.d1!);
    return c.json(epTxn08ResponseSchema.parse(result), 200);
  },
);
