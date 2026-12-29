import { healthResponseSchema } from '@pulikkal/shared/schemas/auth';
import { Hono } from 'hono';
import type { AppEnv, Env } from './env';
import { AppError } from './lib/errors';
import { nowISO } from './lib/time';
import { branchMiddleware } from './middleware/branch';
import { handleAppError } from './middleware/error';
import { securityHeadersMiddleware } from './middleware/headers';
import { idempotencyMiddleware } from './middleware/idempotency';
import { assertAllRoutesHaveEndpointId, registerRouteMetadata, requireRole } from './middleware/role';
import { sessionMiddleware } from './middleware/session';
import { adminRoutes } from './modules/admin/routes';
import { auditRoutes } from './modules/audit/routes';
import { authRoutes } from './modules/auth/routes';
import { classRoutes } from './modules/classes/routes';
import { dashboardRoutes } from './modules/dashboard/routes';
import { fileRoutes } from './modules/files/routes';
import { groupRoutes } from './modules/groups/routes';
import { jobRoutes } from './modules/jobs/routes';
import { paymentRoutes } from './modules/payments/routes';
import { reportRoutes } from './modules/reports/routes';
import { safetyRoutes } from './modules/safety/routes';
import { settingsRoutes } from './modules/settings/routes';
import { staffRoutes } from './modules/staff/routes';
import { studentRoutes } from './modules/students/routes';
import { transactionRoutes } from './modules/transactions/routes';
import { vehicleLogRoutes } from './modules/vehicle-log/routes';
import { gatewayRoutes } from './wa/gateway.routes';
import { waRoutes } from './wa/routes';
import { runScheduledWaHousekeeping } from './wa/scheduler';

export const app = new Hono<AppEnv>();

app.onError(handleAppError);

app.notFound((c) => {
  const err = new AppError('NOT_FOUND');
  return c.json(err.toJSON(), err.status);
});

app.use('*', securityHeadersMiddleware);

// EP-AUTH-06: public health check
registerRouteMetadata('EP-AUTH-06', 'GET', '/api/health', false);
app.get('/api/health', requireRole('EP-AUTH-06'), (c) => {
  const body = healthResponseSchema.parse({
    ok: true,
    time: nowISO(),
  });
  return c.json(body, 200);
});

app.route('/', authRoutes);
app.route('/', adminRoutes);
app.route('/', settingsRoutes);
app.route('/', staffRoutes);
app.route('/', fileRoutes);
app.route('/', studentRoutes);
app.route('/', classRoutes);
app.route('/', paymentRoutes);
app.route('/', groupRoutes);
app.route('/', safetyRoutes);
app.route('/', transactionRoutes);
app.route('/', vehicleLogRoutes);
app.route('/', jobRoutes);
app.route('/', dashboardRoutes);
app.route('/', reportRoutes);
app.route('/', auditRoutes);
app.route('/', waRoutes);
app.route('/', gatewayRoutes);

// Local-only test routes (absent in staging/production, T-AUTH-14).
app.all('/api/test/*', async (c, next) => {
  if (c.env.ENV !== 'local') {
    throw new AppError('NOT_FOUND');
  }
  await next();
});

app.get('/api/test/branch-ping', sessionMiddleware, branchMiddleware, (c) => {
  return c.json({ ok: true, branch: c.var.branch!.slug }, 200);
});

app.post(
  '/api/test/idempotency',
  sessionMiddleware,
  branchMiddleware,
  idempotencyMiddleware('TEST-IDEM'),
  async (c) => {
    const rawBody = (await c.req.json().catch(() => ({}))) as { value?: string };
    const d1 = c.var.d1!;
    const idem = c.var.idempotency!;

    const counter = await d1
      .prepare("SELECT value FROM counters WHERE name = 'student'")
      .first<{ value: number }>();
    const nextValue = (counter?.value ?? 0) + 1;
    const responseBody = { ok: true, count: nextValue, value: rawBody.value ?? null };

    // Lets a test make two requests with the same key overlap on purpose (this route exists only locally).
    const delayMs = Number(c.req.header('X-Test-Delay-Ms') ?? 0);
    if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, Math.min(delayMs, 1000)));

    await d1.batch([
      d1.prepare("UPDATE counters SET value = value + 1 WHERE name = 'student'"),
      idem.insertStatement(d1, responseBody, 200, null),
    ]);

    return c.json(responseBody, 200);
  },
);

app.get('/api/test/service-limit', () => {
  throw new Error('D1_LIMIT: exceeded daily rows read quota');
});

assertAllRoutesHaveEndpointId(app);

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledEvent, env: Env, _ctx: ExecutionContext): Promise<void> {
    await runScheduledWaHousekeeping(env);
  },
};
