import { Hono } from 'hono';
import type { AppEnv } from '../../env';
import { readJsonBody } from '../../lib/http';
import { branchMiddleware } from '../../middleware/branch';
import { registerRouteMetadata, requireRole } from '../../middleware/role';
import { sessionMiddleware } from '../../middleware/session';
import { getBranchPaymentQrResponse, getSettingsForUser, updateBranchSetting } from './service';

export const settingsRoutes = new Hono<AppEnv>();

// EP-SET-01: GET /api/settings
registerRouteMetadata('EP-SET-01', 'GET', '/api/settings', true);
settingsRoutes.get(
  '/api/settings',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-SET-01'),
  async (c) => {
    const result = await getSettingsForUser(c.var.db!, c.var.user!);
    return c.json(result, 200);
  },
);

// EP-SET-02: PUT /api/settings/:key
registerRouteMetadata('EP-SET-02', 'PUT', '/api/settings/:key', true);
settingsRoutes.put(
  '/api/settings/:key',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-SET-02'),
  async (c) => {
    const body = await readJsonBody(c);
    const saved = await updateBranchSetting(
      c.var.db!,
      c.var.d1!,
      c.var.user!,
      c.var.client ?? null,
      c.req.param('key'),
      body,
    );
    return c.json(saved, 200);
  },
);

// EP-SET-03: GET /api/settings/payment-qr
registerRouteMetadata('EP-SET-03', 'GET', '/api/settings/payment-qr', true);
settingsRoutes.get(
  '/api/settings/payment-qr',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-SET-03'),
  async (c) => {
    return getBranchPaymentQrResponse(c.var.db!, c.var.files!);
  },
);
