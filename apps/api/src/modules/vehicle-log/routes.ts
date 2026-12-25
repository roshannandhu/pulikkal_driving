import {
  epVeh01ResponseSchema,
  epVeh02QuerySchema,
  epVeh02ResponseSchema,
  epVeh03RequestSchema,
  epVeh03ResponseSchema,
  epVeh04RequestSchema,
  epVeh04ResponseSchema,
} from '@pulikkal/shared/schemas/vehicle-log';
import { Hono } from 'hono';
import type { AppEnv } from '../../env';
import { parseWithSchema } from '../../lib/errors';
import { parsePositiveId, readJsonBody } from '../../lib/http';
import { branchMiddleware } from '../../middleware/branch';
import { idempotencyMiddleware } from '../../middleware/idempotency';
import { registerRouteMetadata, requireRole } from '../../middleware/role';
import { sessionMiddleware } from '../../middleware/session';
import {
  createVehicleLogEntry,
  listVehicleLogs,
  listVehiclesForLog,
  voidVehicleLogEntry,
} from './service';

export const vehicleLogRoutes = new Hono<AppEnv>();

// EP-VEH-01: GET /api/vehicle-log/vehicles
registerRouteMetadata('EP-VEH-01', 'GET', '/api/vehicle-log/vehicles', true);
vehicleLogRoutes.get(
  '/api/vehicle-log/vehicles',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-VEH-01'),
  async (c) => {
    const result = await listVehiclesForLog(c.var.db!, c.var.d1!);
    return c.json(epVeh01ResponseSchema.parse(result), 200);
  },
);

// EP-VEH-02: GET /api/vehicle-log
registerRouteMetadata('EP-VEH-02', 'GET', '/api/vehicle-log', true);
vehicleLogRoutes.get(
  '/api/vehicle-log',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-VEH-02'),
  async (c) => {
    const query = parseWithSchema(epVeh02QuerySchema, c.req.query());
    const result = await listVehicleLogs(c.var.db!, c.var.d1!, c.var.user!, query);
    return c.json(epVeh02ResponseSchema.parse(result), 200);
  },
);

// EP-VEH-03: POST /api/vehicle-log (Idem, VI only)
registerRouteMetadata('EP-VEH-03', 'POST', '/api/vehicle-log', true);
vehicleLogRoutes.post(
  '/api/vehicle-log',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-VEH-03'),
  idempotencyMiddleware('EP-VEH-03'),
  async (c) => {
    const body = parseWithSchema(epVeh03RequestSchema, await readJsonBody(c));
    const result = await createVehicleLogEntry(
      c.var.db!,
      c.var.d1!,
      c.var.user!,
      c.var.client ?? null,
      body,
      c.var.idempotency!,
    );
    return c.json(epVeh03ResponseSchema.parse(result), 200);
  },
);

// EP-VEH-04: POST /api/vehicle-log/:id/void (SA/ST only)
registerRouteMetadata('EP-VEH-04', 'POST', '/api/vehicle-log/:id/void', true);
vehicleLogRoutes.post(
  '/api/vehicle-log/:id/void',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-VEH-04'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const body = parseWithSchema(epVeh04RequestSchema, await readJsonBody(c));
    const result = await voidVehicleLogEntry(
      c.var.db!,
      c.var.d1!,
      c.var.user!,
      c.var.client ?? null,
      id,
      body,
    );
    return c.json(epVeh04ResponseSchema.parse(result), 200);
  },
);
