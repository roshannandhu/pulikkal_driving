import { epRep01QuerySchema, epRep01ResponseSchema } from '@pulikkal/shared/schemas/reports';
import { Hono } from 'hono';
import type { AppEnv } from '../../env';
import { parseWithSchema } from '../../lib/errors';
import { branchMiddleware } from '../../middleware/branch';
import { registerRouteMetadata, requireRole } from '../../middleware/role';
import { sessionMiddleware } from '../../middleware/session';
import { generateBranchReport } from './service';

export const reportRoutes = new Hono<AppEnv>();

// EP-REP-01: GET /api/reports/:kind
registerRouteMetadata('EP-REP-01', 'GET', '/api/reports/:kind', true);
reportRoutes.get(
  '/api/reports/:kind',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-REP-01'),
  async (c) => {
    const query = parseWithSchema(epRep01QuerySchema, c.req.query());
    const result = await generateBranchReport(c.var.db!, c.var.d1!, c.req.param('kind'), query);
    return c.json(epRep01ResponseSchema.parse(result), 200);
  },
);
