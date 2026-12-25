import { epAud01QuerySchema, epAud01ResponseSchema } from '@pulikkal/shared/schemas/audit';
import { Hono } from 'hono';
import type { AppEnv } from '../../env';
import { parseWithSchema } from '../../lib/errors';
import { branchMiddleware } from '../../middleware/branch';
import { registerRouteMetadata, requireRole } from '../../middleware/role';
import { sessionMiddleware } from '../../middleware/session';
import { listBranchAudit } from './service';

export const auditRoutes = new Hono<AppEnv>();

// EP-AUD-01: GET /api/audit (SA only)
registerRouteMetadata('EP-AUD-01', 'GET', '/api/audit', true);
auditRoutes.get(
  '/api/audit',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-AUD-01'),
  async (c) => {
    const query = parseWithSchema(epAud01QuerySchema, c.req.query());
    const result = await listBranchAudit(c.var.d1!, query);
    return c.json(epAud01ResponseSchema.parse(result), 200);
  },
);
