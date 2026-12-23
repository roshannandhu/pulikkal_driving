import { healthResponseSchema } from '@pulikkal/shared/schemas/auth';
import { Hono } from 'hono';
import type { AppEnv, Env } from './env';
import { nowISO } from './lib/time';

export const app = new Hono<AppEnv>();

// EP-AUTH-06: public health check
app.get('/api/health', (c) => {
  const body = healthResponseSchema.parse({
    ok: true,
    time: nowISO(),
  });
  return c.json(body, 200);
});

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledEvent, _env: Env, _ctx: ExecutionContext): Promise<void> {
    // Scheduled steps arrive in Phases 4 and 6 (docs/02 §8).
  },
};
