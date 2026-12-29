import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineWorkersConfig, readD1Migrations } from '@cloudflare/vitest-pool-workers/config';

const apiDir = path.dirname(fileURLToPath(import.meta.url));

export default defineWorkersConfig(async () => {
  const centralMigrations = await readD1Migrations(path.join(apiDir, 'migrations/central'));
  const branchMigrations = await readD1Migrations(path.join(apiDir, 'migrations/branch'));

  return {
    test: {
      name: 'api',
      // GitHub's runner is slower than a developer PC. A 30 s test that times out there breaks the Workers
      // pool's storage isolation for the rest of its file, so CI gets more time (CI=true is set by GitHub).
      testTimeout: process.env.CI ? 120000 : 30000,
      hookTimeout: process.env.CI ? 120000 : 10000,
      poolOptions: {
        workers: {
          wrangler: { configPath: './wrangler.jsonc' },
          miniflare: {
            bindings: {
              CENTRAL_MIGRATIONS: centralMigrations,
              BRANCH_MIGRATIONS: branchMigrations,
              ENV: 'local',
              // The tests read this value (GW_SECRET in the test files; the placeholder allowed by ops/check-secrets.mjs). It used to come
              // only from the developer's ignored .dev.vars, so every gateway call was refused (401) on GitHub.
              GATEWAY_SECRET: 'local-dev-secret',
              APP_ORIGIN: 'http://localhost:5173',
              GOOGLE_WEB_CLIENT_ID: 'test-google-client-id.apps.googleusercontent.com',
            },
          },
        },
      },
    },
  };
});
