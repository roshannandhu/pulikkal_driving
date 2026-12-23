import type { D1Migration } from '@cloudflare/vitest-pool-workers';
import type { Env } from './env';

declare module 'cloudflare:test' {
  interface ProvidedEnv extends Env {
    CENTRAL_MIGRATIONS: D1Migration[];
    BRANCH_MIGRATIONS: D1Migration[];
  }
}
