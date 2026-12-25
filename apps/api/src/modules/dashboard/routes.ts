import { epDash01QuerySchema, epDash03ResponseSchema } from '@pulikkal/shared/schemas/dashboard';
import { Hono } from 'hono';
import type { AppEnv } from '../../env';
import { parseWithSchema } from '../../lib/errors';
import { branchMiddleware } from '../../middleware/branch';
import { registerRouteMetadata, requireRole } from '../../middleware/role';
import { sessionMiddleware } from '../../middleware/session';
import { computeBranchAlerts } from './alerts.service';
import { getBranchDashboard, getInstructorDashboard } from './service';

export const dashboardRoutes = new Hono<AppEnv>();

// EP-DASH-01: GET /api/dashboard
registerRouteMetadata('EP-DASH-01', 'GET', '/api/dashboard', true);
dashboardRoutes.get(
  '/api/dashboard',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-DASH-01'),
  async (c) => {
    const query = parseWithSchema(epDash01QuerySchema, c.req.query());
    const result = await getBranchDashboard(c.var.db!, c.var.d1!, query);
    return c.json(result, 200);
  },
);

// EP-DASH-02: GET /api/dashboard/instructor
registerRouteMetadata('EP-DASH-02', 'GET', '/api/dashboard/instructor', true);
dashboardRoutes.get(
  '/api/dashboard/instructor',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-DASH-02'),
  async (c) => {
    const result = await getInstructorDashboard(c.var.db!, c.var.d1!, c.var.user!);
    return c.json(result, 200);
  },
);

// EP-DASH-03: GET /api/alerts
registerRouteMetadata('EP-DASH-03', 'GET', '/api/alerts', true);
dashboardRoutes.get(
  '/api/alerts',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-DASH-03'),
  async (c) => {
    const branch = c.var.branch!;
    const items = await computeBranchAlerts(
      c.env.DB_CENTRAL,
      c.var.d1!,
      {
        id: branch.id,
        slug: branch.slug,
        name: branch.name,
        wa_sender_id: branch.wa_sender_id,
      },
      c.var.user!.role,
    );
    return c.json(epDash03ResponseSchema.parse({ items }), 200);
  },
);
